import { detectLanguage, isSupportedLanguage } from "@/lib/analyzer/language-detector";
import { ANALYZER_LIMITS } from "@/lib/analyzer/limits";
import { resolveProjectDependencies } from "@/lib/analyzer/resolver";
import {
  defaultAnalyzerRegistry,
  type AnalyzerRegistry,
} from "@/lib/analyzer/registry";
import {
  createEmptyFileAnalysisResult,
  type FileAnalysisResult,
  type SourceInput,
} from "@/lib/analyzer/types";

export interface BatchAnalysisSummary {
  totalFiles: number;
  parsedFiles: number;
  partialFiles: number;
  unsupportedFiles: number;
  errorFiles: number;
  truncatedFiles: number;
  results: FileAnalysisResult[];
}

/**
 * Analyzes a single source file statically without ever executing its code.
 * Enforces size limits, detects language, dispatches to the matching AST adapter,
 * and isolates syntax or unexpected parser errors.
 */
export function analyzeSourceFile(
  input: SourceInput,
  registry: AnalyzerRegistry = defaultAnalyzerRegistry
): FileAnalysisResult {
  const sizeBytes = Buffer.byteLength(input.content, "utf8");
  const detection = detectLanguage(input.filePath, input.content, input.declaredLanguage);

  if (sizeBytes > ANALYZER_LIMITS.MAX_SOURCE_FILE_BYTES) {
    const result = createEmptyFileAnalysisResult(
      input,
      detection.language,
      detection.supported,
      "error",
      "guard",
      "1.0"
    );
    result.errors.push({
      filePath: input.filePath,
      errorType: "file_too_large",
      message: `File size (${sizeBytes} bytes) exceeds parser limit of ${ANALYZER_LIMITS.MAX_SOURCE_FILE_BYTES} bytes.`,
      line: null,
      column: null,
      recoverable: false,
    });
    return result;
  }

  if (!detection.supported || !isSupportedLanguage(detection.language)) {
    const result = createEmptyFileAnalysisResult(
      input,
      detection.language,
      false,
      "unsupported",
      "none",
      "0.0"
    );
    result.errors.push({
      filePath: input.filePath,
      errorType: "unsupported_language",
      message: `Language '${detection.language}' is not yet supported for AST parsing. ${detection.reason}`,
      line: null,
      column: null,
      recoverable: false,
    });
    return result;
  }

  const adapter = registry.getAnalyzer(detection.language);
  if (!adapter) {
    const result = createEmptyFileAnalysisResult(
      input,
      detection.language,
      false,
      "unsupported",
      "none",
      "0.0"
    );
    result.errors.push({
      filePath: input.filePath,
      errorType: "unsupported_language",
      message: `No analyzer adapter registered for language '${detection.language}'.`,
      line: null,
      column: null,
      recoverable: false,
    });
    return result;
  }

  try {
    return adapter.analyze(input, detection.language);
  } catch (error) {
    const result = createEmptyFileAnalysisResult(
      input,
      detection.language,
      true,
      "error",
      adapter.id,
      "unknown"
    );
    result.errors.push({
      filePath: input.filePath,
      errorType: "internal_error",
      message: error instanceof Error ? error.message : "Unexpected parser failure.",
      line: null,
      column: null,
      recoverable: false,
    });
    return result;
  }
}

/**
 * Analyzes multiple source files with strict batch limit and fault isolation:
 * one malformed or unsupported file never halts analysis of valid files.
 */
export function analyzeSourceFiles(
  inputs: ReadonlyArray<SourceInput>,
  registry: AnalyzerRegistry = defaultAnalyzerRegistry
): BatchAnalysisSummary {
  const capped = inputs.slice(0, ANALYZER_LIMITS.MAX_FILES_PER_ANALYSIS);
  const truncatedFiles = Math.max(0, inputs.length - capped.length);

  const results: FileAnalysisResult[] = [];
  let parsedFiles = 0;
  let partialFiles = 0;
  let unsupportedFiles = 0;
  let errorFiles = 0;

  for (const input of capped) {
    const fileResult = analyzeSourceFile(input, registry);
    results.push(fileResult);

    if (fileResult.status === "parsed") parsedFiles++;
    else if (fileResult.status === "partial") partialFiles++;
    else if (fileResult.status === "unsupported") unsupportedFiles++;
    else errorFiles++;
  }

  // Milestone 4.4: Cross-file dependency resolution & package.json classification.
  resolveProjectDependencies(capped, results);

  return {
    totalFiles: capped.length,
    parsedFiles,
    partialFiles,
    unsupportedFiles,
    errorFiles,
    truncatedFiles,
    results,
  };
}
