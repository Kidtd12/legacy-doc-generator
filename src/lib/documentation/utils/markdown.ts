/**
 * Escapes text for safe placement inside a GitHub Flavored Markdown table cell.
 */
export function escapeTableCell(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("\r", " ")
    .replaceAll("|", "\\|")
    .trim() || "—";
}

/**
 * Generates a deterministic, URL- and DB-safe slug.
 */
export function slugify(input: string, maxLength = 120): string {
  const slug = input
    .toLowerCase()
    .replace(/[^a-z0-9/_-]+/g, "-")
    .replaceAll("/", "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return (slug || "document").slice(0, maxLength);
}

export function formatCodeSpan(value: string): string {
  // Choose a backtick fence longer than any consecutive backticks inside value.
  const maxRun = Math.max(0, ...(value.match(/`+/g) ?? []).map((m) => m.length));
  const fence = "`".repeat(maxRun + 1);
  const padded = value.startsWith("`") || value.endsWith("`") ? ` ${value} ` : value;
  return `${fence}${padded}${fence}`;
}

export function formatCodeBlock(code: string, language = ""): string {
  const maxRun = Math.max(2, ...(code.match(/`+/g) ?? []).map((m) => m.length));
  const fence = "`".repeat(maxRun + 1);
  return `${fence}${language}\n${code.replace(/\s+$/, "")}\n${fence}`;
}

export function buildMarkdownTable(
  headers: ReadonlyArray<string>,
  rows: ReadonlyArray<ReadonlyArray<string | null | undefined>>
): string {
  const headerLine = `| ${headers.map((h) => escapeTableCell(h)).join(" | ")} |`;
  const sepLine = `| ${headers.map(() => "---").join(" | ")} |`;
  const bodyLines = rows.map(
    (row) => `| ${headers.map((_, idx) => escapeTableCell(row[idx] ?? null)).join(" | ")} |`
  );
  return [headerLine, sepLine, ...bodyLines].join("\n");
}

export interface TocHeading {
  level: number;
  text: string;
  id: string;
}

/**
 * Extracts Markdown headings (levels 2–3) for client-side Table of Contents navigation,
 * ignoring headings that appear inside fenced code blocks.
 */
export function extractHeadingsForToc(markdown: string): TocHeading[] {
  const headings: TocHeading[] = [];
  const lines = markdown.split(/\r?\n/);
  let inFence = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^(#{2,3})\s+(.+?)\s*$/);
    if (!match) continue;
    const text = match[2].replace(/`/g, "").trim();
    headings.push({
      level: match[1].length,
      text,
      id: slugify(text, 80),
    });
  }

  return headings;
}

export function truncateText(value: string, maxLength = 300): string {
  const cleaned = value.trim();
  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength - 3)}...`;
}
