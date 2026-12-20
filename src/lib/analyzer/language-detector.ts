import path from "node:path";
import type {
  DetectedLanguage,
  LanguageDetectionResult,
  SupportedLanguage,
} from "@/lib/analyzer/types";

const EXTENSION_MAP: Record<string, DetectedLanguage> = {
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
  ".cs": "csharp",
  ".php": "php",
  ".c": "c",
  ".h": "c",
  ".cpp": "cpp",
  ".cc": "cpp",
  ".cxx": "cpp",
  ".hpp": "cpp",
  ".hh": "cpp",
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

export const SUPPORTED_LANGUAGES = new Set<SupportedLanguage>([
  "javascript",
  "jsx",
  "typescript",
  "tsx",
]);

export function isSupportedLanguage(language: DetectedLanguage): language is SupportedLanguage {
  return SUPPORTED_LANGUAGES.has(language as SupportedLanguage);
}

/**
 * Supplementary content hint check ONLY for distinguishing ambiguous .js files that contain JSX syntax.
 * Never used to extract code structures (all structure extraction uses real AST parsing).
 */
function hasLikelyJsxHint(content: string): boolean {
  return /return\s*\(\s*<[A-Za-z]/.test(content) || /<[A-Za-z][A-Za-z0-9]*(\s+[^>]*)?>/.test(content);
}

export function detectLanguage(
  filePath: string,
  content = "",
  declaredLanguage?: string | null
): LanguageDetectionResult {
  const ext = path.posix.extname(filePath.replaceAll("\\", "/").toLowerCase());
  const mapped = EXTENSION_MAP[ext];

  if (mapped) {
    // Legacy React projects frequently save JSX components with a .js extension.
    if (mapped === "javascript" && content && hasLikelyJsxHint(content)) {
      return {
        language: "jsx",
        supported: true,
        confidence: "medium",
        reason: `Extension '${ext}' detected with JSX syntax hint; upgraded to JSX parser mode.`,
      };
    }

    return {
      language: mapped,
      supported: isSupportedLanguage(mapped),
      confidence: "high",
      reason: `Detected from file extension '${ext}'.`,
    };
  }

  // Fallback for known declared language metadata when extension is missing/custom.
  if (declaredLanguage) {
    const normalized = declaredLanguage.toLowerCase() as DetectedLanguage;
    if (isSupportedLanguage(normalized)) {
      return {
        language: normalized,
        supported: true,
        confidence: "low",
        reason: `Detected from declared metadata language '${declaredLanguage}'.`,
      };
    }
  }

  // Handle shebang for JS CLI scripts without extensions.
  if (content.startsWith("#!/usr/bin/env node") || content.startsWith("#!/usr/bin/node")) {
    return {
      language: "javascript",
      supported: true,
      confidence: "medium",
      reason: "Detected from Node.js shebang header.",
    };
  }

  return {
    language: "unknown",
    supported: false,
    confidence: "low",
    reason: ext
      ? `File extension '${ext}' is not recognized by the analyzer.`
      : "File has no recognized extension or language signature.",
  };
}
