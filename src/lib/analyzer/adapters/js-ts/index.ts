import { parse, type ParserOptions, type ParserPlugin } from "@babel/parser";
import type { File as BabelFile } from "@babel/types";
import { extractApiEndpoints } from "@/lib/analyzer/adapters/js-ts/api-routes";
import { extractClassesAndTypes } from "@/lib/analyzer/adapters/js-ts/classes";
import { extractDependencies } from "@/lib/analyzer/adapters/js-ts/dependencies";
import { extractFunctionsAndMethods } from "@/lib/analyzer/adapters/js-ts/functions";
import { extractRelationships } from "@/lib/analyzer/adapters/js-ts/relationships";
import { ANALYZER_LIMITS } from "@/lib/analyzer/limits";
import {
  createEmptyFileAnalysisResult,
  type FileAnalysisResult,
  type LanguageAnalyzer,
  type ParserErrorItem,
  type SourceInput,
  type SupportedLanguage,
} from "@/lib/analyzer/types";

interface BabelLikeSyntaxError {
  message?: string;
  loc?: { line?: number; column?: number };
  pos?: number;
  reasonCode?: string;
}

function getPluginsForLanguage(language: SupportedLanguage): ParserPlugin[] {
  const plugins: ParserPlugin[] = [
    ["decorators", { decoratorsBeforeExport: true }],
    "classProperties",
    "classPrivateProperties",
    "classPrivateMethods",
    "classStaticBlock",
    "dynamicImport",
    "exportDefaultFrom",
    "exportNamespaceFrom",
    "importMeta",
    "logicalAssignment",
    "nullishCoalescingOperator",
    "numericSeparator",
    "objectRestSpread",
    "optionalCatchBinding",
    "optionalChaining",
    "topLevelAwait",
  ];

  if (language === "typescript" || language === "tsx") {
    plugins.push("typescript");
  }
  if (language === "jsx" || language === "tsx") {
    plugins.push("jsx");
  }

  return plugins;
}

function normalizeBabelError(
  filePath: string,
  err: unknown,
  recoverable: boolean
): ParserErrorItem {
  const e = err as BabelLikeSyntaxError;
  const line = typeof e?.loc?.line === "number" ? e.loc.line : null;
  // Babel reports 0-based columns; normalize to 1-based for developer readability.
  const column = typeof e?.loc?.column === "number" ? e.loc.column + 1 : null;
  const rawMessage = typeof e?.message === "string" ? e.message : "Unknown syntax error.";

  return {
    filePath,
    errorType: "syntax_error",
    message: rawMessage,
    line,
    column,
    recoverable,
  };
}

/**
 * Computes AST node count and maximum nesting depth iteratively to avoid
 * call-stack overflow on malicious or deeply nested legacy source files.
 */
function measureAstShape(
  ast: BabelFile
): { nodeCount: number; maxDepth: number; limitExceeded: boolean; reason: string | null } {
  let nodeCount = 0;
  let maxDepth = 0;
  const stack: Array<{ node: unknown; depth: number }> = [{ node: ast, depth: 1 }];

  while (stack.length > 0) {
    const current = stack.pop()!;
    const { node, depth } = current;
    if (!node || typeof node !== "object") continue;

    if (Array.isArray(node)) {
      for (let i = node.length - 1; i >= 0; i--) {
        stack.push({ node: node[i], depth });
      }
      continue;
    }

    const record = node as Record<string, unknown>;
    if (typeof record.type !== "string") continue;

    nodeCount++;
    if (depth > maxDepth) maxDepth = depth;

    if (depth > ANALYZER_LIMITS.MAX_AST_DEPTH) {
      return {
        nodeCount,
        maxDepth,
        limitExceeded: true,
        reason: `AST nesting depth exceeded maximum allowed limit of ${ANALYZER_LIMITS.MAX_AST_DEPTH}.`,
      };
    }

    if (nodeCount > ANALYZER_LIMITS.MAX_AST_NODES) {
      return {
        nodeCount,
        maxDepth,
        limitExceeded: true,
        reason: `AST node count exceeded maximum allowed limit of ${ANALYZER_LIMITS.MAX_AST_NODES}.`,
      };
    }

    for (const key of Object.keys(record)) {
      // Skip non-structural metadata keys to stay fast and accurate.
      if (
        key === "loc" ||
        key === "start" ||
        key === "end" ||
        key === "extra" ||
        key === "tokens" ||
        key === "comments" ||
        key === "leadingComments" ||
        key === "trailingComments" ||
        key === "innerComments" ||
        key === "errors"
      ) {
        continue;
      }
      const value = record[key];
      if (value && typeof value === "object") {
        stack.push({ node: value, depth: depth + 1 });
      }
    }
  }

  return { nodeCount, maxDepth, limitExceeded: false, reason: null };
}

/**
 * Milestone 4.1 AST Analyzer for JavaScript, JSX, TypeScript, and TSX.
 * Uses @babel/parser (static parsing only — never executes source code).
 * Symbol extraction adapters attach cleanly in Milestones 4.2–4.6.
 */
export class JsTsAnalyzer implements LanguageAnalyzer {
  public readonly id = "babel-js-ts";
  public readonly displayName = "Babel JS/TS AST Analyzer";
  public readonly supportedLanguages: ReadonlyArray<SupportedLanguage> = [
    "javascript",
    "jsx",
    "typescript",
    "tsx",
  ];

  public analyze(input: SourceInput, detectedLanguage: SupportedLanguage): FileAnalysisResult {
    const startTime = performance.now();
    const result = createEmptyFileAnalysisResult(
      input,
      detectedLanguage,
      true,
      "parsed",
      this.id,
      "7.x"
    );

    const options: ParserOptions = {
      sourceType: "unambiguous",
      sourceFilename: input.filePath,
      errorRecovery: true,
      allowReturnOutsideFunction: true,
      allowAwaitOutsideFunction: true,
      allowSuperOutsideMethod: true,
      attachComment: true,
      plugins: getPluginsForLanguage(detectedLanguage),
    };

    let ast: BabelFile;
    try {
      ast = parse(input.content, options);
    } catch (error) {
      // Retry without JSX in case an ambiguous .js file had comparison operators (e.g. a < b > c).
      if (detectedLanguage === "jsx") {
        try {
          ast = parse(input.content, {
            ...options,
            plugins: getPluginsForLanguage("javascript"),
          });
          result.language = "javascript";
        } catch (retryError) {
          result.status = "error";
          result.errors.push(normalizeBabelError(input.filePath, retryError, false));
          result.metadata.parseDurationMs = Number((performance.now() - startTime).toFixed(2));
          return result;
        }
      } else {
        result.status = "error";
        result.errors.push(normalizeBabelError(input.filePath, error, false));
        result.metadata.parseDurationMs = Number((performance.now() - startTime).toFixed(2));
        return result;
      }
    }

    // Collect recoverable syntax errors reported by Babel's errorRecovery mode.
    const recoverableErrors = (ast as unknown as { errors?: unknown[] }).errors;
    if (Array.isArray(recoverableErrors) && recoverableErrors.length > 0) {
      result.metadata.recoveredFromErrors = true;
      result.status = "partial";
      for (const err of recoverableErrors) {
        result.errors.push(normalizeBabelError(input.filePath, err, true));
      }
    }

    result.metadata.sourceType = ast.program.sourceType === "module" ? "module" : "script";

    const shape = measureAstShape(ast);
    result.metadata.astNodeCount = shape.nodeCount;
    result.metadata.astMaxDepth = shape.maxDepth;

    if (shape.limitExceeded) {
      result.status = "error";
      result.errors.push({
        filePath: input.filePath,
        errorType: "ast_depth_exceeded",
        message: shape.reason ?? "AST complexity limit exceeded.",
        line: null,
        column: null,
        recoverable: false,
      });
    } else {
      // Milestone 4.2: Real AST extraction of functions & methods.
      const extracted = extractFunctionsAndMethods(ast, input.content);
      result.functions = extracted.functions;
      result.methods = extracted.methods;

      // Milestone 4.3: Real AST extraction of classes, interfaces, properties, types, enums & namespaces.
      const oop = extractClassesAndTypes(ast, input.content);
      result.classes = oop.classes;
      result.interfaces = oop.interfaces;
      result.typeAliases = oop.typeAliases;
      result.enums = oop.enums;
      result.namespaces = oop.namespaces;

      // Milestone 4.4: Real AST extraction of imports, requires, re-exports & dynamic imports.
      const deps = extractDependencies(ast);
      result.imports = deps.imports;
      result.dependencies = deps.dependencies;

      // Milestone 4.5: Real AST API endpoint detection (Next.js App Router & Express).
      result.apiEndpoints = extractApiEndpoints(ast, input.content, input.filePath);

      // Milestone 4.6: Real AST component relationship extraction (CALLS, IMPORTS, EXTENDS, IMPLEMENTS, USES, CONTAINS).
      result.relationships = extractRelationships({
        ast,
        source: input.content,
        filePath: input.filePath,
        functions: result.functions,
        methods: result.methods,
        classes: result.classes,
        interfaces: result.interfaces,
        dependencies: result.dependencies,
      });
    }

    const durationMs = performance.now() - startTime;
    result.metadata.parseDurationMs = Number(durationMs.toFixed(2));
    if (durationMs > ANALYZER_LIMITS.MAX_FILE_PARSE_TIME_MS && result.status === "parsed") {
      result.errors.push({
        filePath: input.filePath,
        errorType: "parse_timeout",
        message: `Parsing exceeded soft duration budget of ${ANALYZER_LIMITS.MAX_FILE_PARSE_TIME_MS} ms.`,
        line: null,
        column: null,
        recoverable: true,
      });
    }

    return result;
  }
}
