export const ANALYZER_LIMITS = {
  /** Maximum single source file size parsed by the AST engine (2 MB). */
  MAX_SOURCE_FILE_BYTES: 2 * 1024 * 1024,
  /** Maximum files processed in a single project analysis run. */
  MAX_FILES_PER_ANALYSIS: 250,
  /** Maximum AST nesting depth allowed during traversal to prevent stack overflow. */
  MAX_AST_DEPTH: 160,
  /** Soft node count limit per file to prevent runaway memory use on minified blobs. */
  MAX_AST_NODES: 120_000,
  /** Soft per-file parse duration budget in milliseconds. */
  MAX_FILE_PARSE_TIME_MS: 3_000,
} as const;
