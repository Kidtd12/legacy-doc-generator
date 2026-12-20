export const MERMAID_LIMITS = {
  MAX_CLASS_NODES: 40,
  MAX_DEPENDENCY_NODES: 45,
  MAX_DEPENDENCY_EDGES: 100,
  MAX_FUNCTION_REL_NODES: 45,
  MAX_FUNCTION_REL_EDGES: 90,
  MAX_FLOWCHART_NODES: 40,
  MAX_ARCH_NODES: 40,
  MAX_LABEL_LENGTH: 64,
} as const;

/**
 * Creates a deterministic, collision-free Mermaid node ID allocator.
 * Guarantees IDs contain only [A-Za-z0-9_] and never collide with Mermaid keywords.
 */
export function createMermaidIdFactory(prefix = "N"): {
  getId(key: string): string;
  size(): number;
} {
  const map = new Map<string, string>();
  let counter = 0;

  return {
    getId(key: string): string {
      const existing = map.get(key);
      if (existing) return existing;
      counter++;
      const id = `${prefix}${counter}`;
      map.set(key, id);
      return id;
    },
    size(): number {
      return map.size;
    },
  };
}

/**
 * Sanitizes text for placement inside quoted Mermaid labels so special characters,
 * generics, quotes, or HTML tags cannot break diagram syntax or inject markup.
 */
export function escapeMermaidLabel(
  raw: string,
  maxLength: number = MERMAID_LIMITS.MAX_LABEL_LENGTH
): string {
  const cleaned = raw
    .replaceAll("\r\n", " ")
    .replaceAll("\n", " ")
    .replaceAll("\r", " ")
    .replaceAll('"', "'")
    .replaceAll("`", "'")
    .replaceAll("<", "‹")
    .replaceAll(">", "›")
    .replaceAll("[", "(")
    .replaceAll("]", ")")
    .replaceAll("{", "(")
    .replaceAll("}", ")")
    .replaceAll("|", "/")
    .replaceAll("#", "sharp")
    .replaceAll(";", ",")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "unnamed";
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 3)}...` : cleaned;
}

/**
 * Sanitizes class/method identifiers for Mermaid classDiagram blocks.
 */
export function sanitizeMermaidIdentifier(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  if (!cleaned) return "Symbol";
  if (/^[0-9]/.test(cleaned)) return `_${cleaned}`;
  const reserved = new Set(["class", "end", "subgraph", "click", "style", "graph", "flowchart"]);
  return reserved.has(cleaned.toLowerCase()) ? `${cleaned}_` : cleaned;
}
