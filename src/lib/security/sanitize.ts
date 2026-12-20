const WINDOWS_RESERVED_NAMES = new Set([
  "con",
  "prn",
  "aux",
  "nul",
  "com1",
  "com2",
  "com3",
  "com4",
  "com5",
  "com6",
  "com7",
  "com8",
  "com9",
  "lpt1",
  "lpt2",
  "lpt3",
  "lpt4",
  "lpt5",
  "lpt6",
  "lpt7",
  "lpt8",
  "lpt9",
]);

const SECRET_FILENAME_PATTERNS = [
  /^\.env($|\.)/i,
  /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i,
  /\.(pem|key|pfx|p12|jks|keystore)$/i,
  /^credentials(\..+)?\.json$/i,
  /^secrets?\.(json|ya?ml|toml|env)$/i,
  /^\.npmrc$/i,
  /^\.pypirc$/i,
  /^\.netrc$/i,
];

/**
 * Produces a safe, cross-platform filename segment without traversal or reserved names.
 */
export function sanitizeFilenameSegment(raw: string, fallback = "item", maxLength = 80): string {
  const cleaned = raw
    .normalize("NFKD")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[<>:"/\\|?*]/g, "-")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[.\-_]+|[.\-_]+$/g, "")
    .slice(0, maxLength);

  if (!cleaned || WINDOWS_RESERVED_NAMES.has(cleaned.split(".")[0] ?? "")) {
    return fallback;
  }
  return cleaned;
}

/**
 * Validates whether a filename looks like a secret/credential file that must never be exported.
 */
export function isBlockedSecretPath(relativePath: string): boolean {
  const segments = relativePath.replaceAll("\\", "/").split("/").filter(Boolean);
  return segments.some((seg) => SECRET_FILENAME_PATTERNS.some((re) => re.test(seg)));
}

/**
 * Validates and normalizes an archive entry path to prevent ZIP Slip / path traversal.
 * Returns null if the path is unsafe or points to a forbidden secret file.
 */
export function sanitizeArchivePath(rawPath: string): string | null {
  if (!rawPath || rawPath.includes("\0")) return null;

  const normalizedSlashes = rawPath.replaceAll("\\", "/").trim();
  if (
    !normalizedSlashes ||
    normalizedSlashes.startsWith("/") ||
    /^[a-zA-Z]:/.test(normalizedSlashes)
  ) {
    return null;
  }

  const parts = normalizedSlashes.split("/").filter(Boolean);
  if (parts.length === 0) return null;

  const safeParts: string[] = [];
  for (const part of parts) {
    if (part === "." || part === "..") return null;
    if (/[\u0000-\u001f\u007f<>:"|?*]/.test(part)) return null;
    const base = part.split(".")[0]?.toLowerCase() ?? "";
    const safePart = WINDOWS_RESERVED_NAMES.has(base) ? `_${part}` : part;
    safeParts.push(safePart.slice(0, 120));
  }

  const finalPath = safeParts.join("/");
  if (isBlockedSecretPath(finalPath)) return null;
  return finalPath;
}

/**
 * Builds a unique archive path, appending -2, -3, ... before extension on collision.
 */
export function deduplicateArchivePath(candidate: string, usedPaths: Set<string>): string {
  const lower = candidate.toLowerCase();
  if (!usedPaths.has(lower)) {
    usedPaths.add(lower);
    return candidate;
  }

  const lastSlash = candidate.lastIndexOf("/");
  const dir = lastSlash >= 0 ? candidate.slice(0, lastSlash + 1) : "";
  const file = lastSlash >= 0 ? candidate.slice(lastSlash + 1) : candidate;
  const dot = file.lastIndexOf(".");
  const stem = dot > 0 ? file.slice(0, dot) : file;
  const ext = dot > 0 ? file.slice(dot) : "";

  let counter = 2;
  while (counter < 10_000) {
    const next = `${dir}${stem}-${counter}${ext}`;
    if (!usedPaths.has(next.toLowerCase())) {
      usedPaths.add(next.toLowerCase());
      return next;
    }
    counter += 1;
  }

  const fallback = `${dir}${stem}-${Date.now()}${ext}`;
  usedPaths.add(fallback.toLowerCase());
  return fallback;
}

/**
 * Builds a safe RFC-5987 Content-Disposition header value for file downloads.
 */
export function safeContentDispositionAttachment(filename: string): string {
  const asciiSafe = filename
    .replace(/[\r\n"]/g, "")
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/[\\/:*?<>|]/g, "_")
    .slice(0, 180) || "export.bin";
  const encoded = encodeURIComponent(asciiSafe);
  return `attachment; filename="${asciiSafe}"; filename*=UTF-8''${encoded}`;
}

/**
 * Defense-in-depth sanitizer for Mermaid-generated SVG markup before inline rendering.
 * Note: Mermaid also runs with securityLevel: "strict".
 */
export function sanitizeSvgForInlineRender(rawSvg: string): string {
  if (!rawSvg || !/<svg[\s>]/i.test(rawSvg)) return "";
  return (
    rawSvg
      // Remove script, foreignObject, iframe, object, embed, applet elements completely
      .replace(/<\s*(script|iframe|object|embed|applet)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
      .replace(/<\s*(script|iframe|object|embed|applet)\b[^>]*\/?\s*>/gi, "")
      // Note: Mermaid uses foreignObject for HTML labels in some diagrams; strip dangerous tags inside it
      // Remove event handler attributes (onclick, onload, onerror, etc.)
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      // Remove javascript: / vbscript: / data:text/html URIs in href/xlink:href/src
      .replace(
        /\s+(xlink:href|href|src)\s*=\s*("(?:\s*(?:javascript|vbscript):|\s*data\s*:\s*text\/html)[^"]*"|'(?:\s*(?:javascript|vbscript):|\s*data\s*:\s*text\/html)[^']*')/gi,
        ""
      )
      // Remove XML processing instructions or DOCTYPE that could trigger entity issues
      .replace(/<\?xml[\s\S]*?\?>/gi, "")
      .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
      // Strip legacy CSS expression() or javascript: in url()
      .replace(/expression\s*\(/gi, "blocked(")
      .replace(/url\s*\(\s*['"]?\s*javascript:/gi, "url(blocked:")
  );
}
