import crypto from "node:crypto";
import path from "node:path";

export const UPLOAD_LIMITS = {
  MAX_SINGLE_FILE_BYTES: 1024 * 1024 * 1024, // 1 GB per file
  MAX_ZIP_UPLOAD_BYTES: 1024 * 1024 * 1024, // 1 GB compressed ZIP
  MAX_TOTAL_UNCOMPRESSED_BYTES: 1024 * 1024 * 1024, // 1 GB extracted/total upload cap
  MAX_FILES_PER_UPLOAD: 2000,
  MAX_FILES_PER_PROJECT: 5000,
  MAX_PATH_LENGTH: 512,
  MAX_ZIP_COMPRESSION_RATIO: 100,
} as const;

const EXTENSION_LANGUAGE_MAP: Record<string, string> = {
  ".js": "javascript",
  ".mjs": "javascript",
  ".cjs": "javascript",
  ".jsx": "jsx",
  ".ts": "typescript",
  ".mts": "typescript",
  ".cts": "typescript",
  ".tsx": "tsx",
  ".py": "python",
  ".java": "java",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".hh": "cpp",
  ".cs": "csharp",
  ".php": "php",
  ".html": "html",
  ".htm": "html",
  ".css": "css",
  ".scss": "css",
  ".less": "css",
  ".json": "json",
  ".sql": "sql",
  ".md": "markdown",
  ".mdx": "markdown",
  ".xml": "xml",
  ".svg": "xml",
  ".yaml": "yaml",
  ".yml": "yaml",
  ".sh": "bash",
  ".bash": "bash",
  ".txt": "plaintext",
};

const SPECIAL_FILENAME_LANGUAGE_MAP: Record<string, string> = {
  readme: "markdown",
  license: "plaintext",
  dockerfile: "plaintext",
  makefile: "plaintext",
  ".gitignore": "plaintext",
  ".env.example": "plaintext",
  ".editorconfig": "plaintext",
  ".prettierrc": "json",
  ".eslintrc": "json",
};

const IGNORED_PATH_SEGMENTS = new Set([
  "node_modules",
  ".git",
  ".next",
  "dist",
  "build",
  "out",
  "__pycache__",
  ".venv",
  "venv",
  "vendor",
  "__MACOSX",
  "coverage",
  ".turbo",
]);

const IGNORED_FILENAMES = new Set([".DS_Store", "Thumbs.db", "desktop.ini"]);

const utf8Decoder = new TextDecoder("utf-8", { fatal: true });

export interface NormalizedPathResult {
  ok: true;
  relativePath: string;
  filename: string;
  extension: string;
  language: string;
  ignoredReason: string | null;
}

export interface RejectedPathResult {
  ok: false;
  reason: string;
}

/**
 * Normalizes and validates a user-supplied relative file path.
 * Blocks path traversal (..), absolute paths, drive letters, null bytes, and control chars.
 */
export function validateRelativePath(rawPath: string): NormalizedPathResult | RejectedPathResult {
  if (!rawPath || typeof rawPath !== "string") {
    return { ok: false, reason: "File path is empty." };
  }

  // Reject null bytes and ASCII control characters immediately.
  if (/[\x00-\x1f\x7f]/.test(rawPath)) {
    return { ok: false, reason: "Path contains invalid control characters." };
  }

  // Normalize slashes and trim leading ./
  let normalized = rawPath.replaceAll("\\", "/").trim();
  while (normalized.startsWith("./")) {
    normalized = normalized.slice(2);
  }

  // Reject absolute paths, drive letters, home paths, and protocol-like paths.
  if (
    normalized.startsWith("/") ||
    normalized.startsWith("~") ||
    /^[a-zA-Z]:/.test(normalized)
  ) {
    return { ok: false, reason: "Absolute or drive-qualified paths are not allowed." };
  }

  const rawSegments = normalized.split("/");
  const cleanSegments: string[] = [];

  for (const segment of rawSegments) {
    if (!segment || segment === ".") continue;
    if (segment === "..") {
      return { ok: false, reason: "Path traversal ('..') segments are not allowed." };
    }
    cleanSegments.push(segment);
  }

  if (cleanSegments.length === 0) {
    return { ok: false, reason: "Path does not contain a valid filename." };
  }

  const relativePath = cleanSegments.join("/");
  if (relativePath.length > UPLOAD_LIMITS.MAX_PATH_LENGTH) {
    return {
      ok: false,
      reason: `Path exceeds maximum length of ${UPLOAD_LIMITS.MAX_PATH_LENGTH} characters.`,
    };
  }

  const filename = cleanSegments[cleanSegments.length - 1];
  const lowerFilename = filename.toLowerCase();

  // Ignore common dependency/cache directories and OS metadata files cleanly.
  if (IGNORED_FILENAMES.has(filename)) {
    return {
      ok: true,
      relativePath,
      filename,
      extension: path.posix.extname(lowerFilename),
      language: "plaintext",
      ignoredReason: "OS metadata file skipped.",
    };
  }

  for (let i = 0; i < cleanSegments.length - 1; i++) {
    if (IGNORED_PATH_SEGMENTS.has(cleanSegments[i])) {
      return {
        ok: true,
        relativePath,
        filename,
        extension: path.posix.extname(lowerFilename),
        language: "plaintext",
        ignoredReason: `Ignored generated/dependency directory (${cleanSegments[i]}/).`,
      };
    }
  }

  const extension = path.posix.extname(lowerFilename);
  const language = EXTENSION_LANGUAGE_MAP[extension] ?? SPECIAL_FILENAME_LANGUAGE_MAP[lowerFilename];

  if (!language) {
    return {
      ok: false,
      reason: extension
        ? `Unsupported file extension '${extension}'.`
        : "Files without a supported extension are not allowed.",
    };
  }

  // Normalize .env.example specifically
  const effectiveExt = extension || lowerFilename.slice(0, 16);

  return {
    ok: true,
    relativePath,
    filename: filename.slice(0, 255),
    extension: effectiveExt.slice(0, 16),
    language,
    ignoredReason: null,
  };
}

export interface ValidatedFileContent {
  ok: true;
  content: string;
  sizeBytes: number;
  lineCount: number;
  sha256Hash: string;
}

export interface RejectedFileContent {
  ok: false;
  reason: string;
}

/**
 * Validates raw file bytes as safe UTF-8 text (never trusts extension alone).
 */
export function validateSourceFileBuffer(buffer: Buffer): ValidatedFileContent | RejectedFileContent {
  const sizeBytes = buffer.byteLength;

  if (sizeBytes > UPLOAD_LIMITS.MAX_SINGLE_FILE_BYTES) {
    return {
      ok: false,
      reason: `File exceeds the ${formatBytes(UPLOAD_LIMITS.MAX_SINGLE_FILE_BYTES)} per-file limit.`,
    };
  }

  // Check for NUL bytes to reject disguised binary files (executables, images, archives, etc.).
  if (buffer.includes(0)) {
    return {
      ok: false,
      reason: "Binary content detected (contains null bytes). Only UTF-8 text source files are allowed.",
    };
  }

  let content: string;
  try {
    content = utf8Decoder.decode(buffer);
  } catch {
    return {
      ok: false,
      reason: "File is not valid UTF-8 text.",
    };
  }

  const sha256Hash = crypto.createHash("sha256").update(buffer).digest("hex");
  const lineCount = content.length === 0 ? 0 : content.split(/\r\n|\r|\n/).length;

  return {
    ok: true,
    content,
    sizeBytes,
    lineCount,
    sha256Hash,
  };
}

export function isZipFile(filename: string, mimeType?: string | null): boolean {
  const lower = filename.toLowerCase();
  return (
    lower.endsWith(".zip") ||
    mimeType === "application/zip" ||
    mimeType === "application/x-zip-compressed"
  );
}

/**
 * Strips a single shared root folder when all ZIP entries live inside one wrapper folder
 * (e.g., "my-repo-main/src/index.ts" -> "src/index.ts").
 */
export function stripCommonZipRoot(paths: string[]): string[] {
  if (paths.length === 0) return paths;
  const firstSegments = paths.map((p) => {
    const idx = p.indexOf("/");
    return idx > 0 ? p.slice(0, idx) : null;
  });

  if (firstSegments.some((seg) => seg === null)) {
    return paths;
  }

  const uniqueRoots = new Set(firstSegments);
  if (uniqueRoots.size !== 1) return paths;

  const rootPrefix = `${firstSegments[0]}/`;
  return paths.map((p) => p.slice(rootPrefix.length));
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function getDisplayLanguageLabel(language: string): string {
  const map: Record<string, string> = {
    javascript: "JavaScript",
    jsx: "JSX",
    typescript: "TypeScript",
    tsx: "TSX",
    python: "Python",
    java: "Java",
    c: "C",
    cpp: "C++",
    csharp: "C#",
    php: "PHP",
    html: "HTML",
    css: "CSS",
    json: "JSON",
    sql: "SQL",
    markdown: "Markdown",
    xml: "XML / SVG",
    yaml: "YAML",
    bash: "Shell / Bash",
    plaintext: "Plain Text",
    mixed: "Mixed",
  };
  return map[language] ?? language;
}
