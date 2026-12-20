import path from "node:path";
import {
  classifySpecifier,
  getPackageRootName,
  isBuiltinModule,
} from "@/lib/analyzer/adapters/js-ts/dependencies";
import type { FileAnalysisResult, SourceInput } from "@/lib/analyzer/types";

const RESOLVE_EXTENSIONS = [
  "",
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
];

/**
 * Safely parses uploaded package.json files (never executes anything) to collect
 * confirmed external package names for accurate dependency classification.
 */
export function extractPackageJsonDependencies(
  inputs: ReadonlyArray<SourceInput>
): Set<string> | undefined {
  const pkgFiles = inputs.filter((input) => {
    const normalized = input.filePath.replaceAll("\\", "/").toLowerCase();
    return normalized === "package.json" || normalized.endsWith("/package.json");
  });

  if (pkgFiles.length === 0) return undefined;

  const names = new Set<string>();
  let parsedAny = false;

  for (const file of pkgFiles) {
    try {
      const json = JSON.parse(file.content) as Record<string, unknown>;
      parsedAny = true;
      for (const section of [
        "dependencies",
        "devDependencies",
        "peerDependencies",
        "optionalDependencies",
      ]) {
        const deps = json[section];
        if (deps && typeof deps === "object" && !Array.isArray(deps)) {
          for (const key of Object.keys(deps)) {
            names.add(key);
          }
        }
      }
    } catch {
      // Ignore malformed package.json safely without halting analysis.
    }
  }

  return parsedAny ? names : undefined;
}

/**
 * Attempts to resolve a relative import specifier against known uploaded project file paths.
 */
export function resolveInternalImportPath(
  fromFilePath: string,
  specifier: string,
  projectPathsSet: ReadonlySet<string>
): string | null {
  if (!specifier.startsWith("./") && !specifier.startsWith("../")) {
    return null;
  }

  const fromDir = path.posix.dirname(fromFilePath.replaceAll("\\", "/"));
  const baseCandidate = path.posix.normalize(path.posix.join(fromDir, specifier));

  for (const ext of RESOLVE_EXTENSIONS) {
    const candidate = `${baseCandidate}${ext}`;
    if (projectPathsSet.has(candidate)) return candidate;
  }

  // Handle TypeScript ESM .js -> .ts mapping (e.g. "./utils.js" -> "src/utils.ts")
  const withoutJs = baseCandidate.replace(/\.(mjs|cjs|js|jsx)$/, "");
  if (withoutJs !== baseCandidate) {
    for (const ext of [".ts", ".tsx", ".mts", ".cts"]) {
      const candidate = `${withoutJs}${ext}`;
      if (projectPathsSet.has(candidate)) return candidate;
    }
  }

  // Handle directory index files
  for (const indexName of ["index.ts", "index.tsx", "index.js", "index.jsx"]) {
    const candidate = path.posix.join(baseCandidate, indexName);
    if (projectPathsSet.has(candidate)) return candidate;
  }

  return null;
}

/**
 * Enriches extracted dependencies across a batch of parsed project files with:
 * - resolved internal target file paths
 * - package.json-confirmed external classification
 * - honest unresolved classification when neither internal nor confirmed external
 */
export function resolveProjectDependencies(
  inputs: ReadonlyArray<SourceInput>,
  results: FileAnalysisResult[]
): void {
  const projectPathsSet = new Set(
    inputs.map((i) => i.filePath.replaceAll("\\", "/"))
  );
  const knownPackages = extractPackageJsonDependencies(inputs);

  for (const result of results) {
    for (const dep of result.dependencies) {
      if (dep.specifier === "<dynamic>") {
        dep.classification = "unresolved";
        dep.resolvedFilePath = null;
        continue;
      }

      if (isBuiltinModule(dep.specifier)) {
        dep.classification = "builtin";
        dep.resolvedFilePath = null;
        continue;
      }

      if (dep.specifier.startsWith("./") || dep.specifier.startsWith("../")) {
        const resolved = resolveInternalImportPath(
          result.filePath,
          dep.specifier,
          projectPathsSet
        );
        dep.resolvedFilePath = resolved;
        dep.classification = resolved ? "internal" : "unresolved";
        continue;
      }

      // Support standard "@/..." alias when src/ exists in the uploaded project.
      if (dep.specifier.startsWith("@/")) {
        const aliasBase = `src/${dep.specifier.slice(2)}`;
        const resolved = resolveInternalImportPath(
          "index.ts",
          `./${aliasBase}`,
          projectPathsSet
        );
        if (resolved) {
          dep.resolvedFilePath = resolved;
          dep.classification = "internal";
          continue;
        }
      }

      if (knownPackages) {
        dep.classification = knownPackages.has(getPackageRootName(dep.specifier))
          ? "external"
          : "unresolved";
      } else {
        dep.classification = classifySpecifier(dep.specifier, undefined);
      }
    }
  }
}
