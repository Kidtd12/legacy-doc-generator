import { builtinModules } from "node:module";
import traverse from "@babel/traverse";
import * as t from "@babel/types";
import type { DependencyInfo } from "@/lib/analyzer/types";

const traverseAst: typeof traverse =
  typeof traverse === "function"
    ? traverse
    : (traverse as unknown as { default: typeof traverse }).default;

const NODE_BUILTINS = new Set<string>([
  ...builtinModules,
  ...builtinModules.map((m) => (m.startsWith("node:") ? m.slice(5) : `node:${m}`)),
]);

export function isBuiltinModule(specifier: string): boolean {
  if (NODE_BUILTINS.has(specifier)) return true;
  if (specifier.startsWith("node:")) return true;
  // Subpath builtin check (e.g., fs/promises)
  const root = specifier.split("/")[0];
  return NODE_BUILTINS.has(root);
}

export function getPackageRootName(specifier: string): string {
  if (specifier.startsWith("@")) {
    const parts = specifier.split("/");
    return parts.length >= 2 ? `${parts[0]}/${parts[1]}` : specifier;
  }
  return specifier.split("/")[0];
}

export function classifySpecifier(
  specifier: string,
  knownExternalPackages?: ReadonlySet<string>
): DependencyInfo["classification"] {
  if (!specifier || specifier === "<dynamic>") return "unresolved";
  if (specifier.startsWith("./") || specifier.startsWith("../") || specifier === "." || specifier === "..") {
    return "internal";
  }
  if (isBuiltinModule(specifier)) {
    return "builtin";
  }
  if (knownExternalPackages) {
    const pkgRoot = getPackageRootName(specifier);
    return knownExternalPackages.has(pkgRoot) ? "external" : "unresolved";
  }
  // Without package.json metadata, do not guess that an unknown bare import is an npm package.
  return "unresolved";
}

export function extractDependencies(
  ast: t.File,
  knownExternalPackages?: ReadonlySet<string>
): { imports: DependencyInfo[]; dependencies: DependencyInfo[] } {
  const dependencies: DependencyInfo[] = [];

  traverseAst(ast, {
    ImportDeclaration(path) {
      const node = path.node;
      const specifier = node.source.value;
      const symbols: DependencyInfo["importedSymbols"] = [];

      if (node.specifiers.length === 0) {
        symbols.push({ local: "*", imported: "*", style: "side_effect" });
      } else {
        for (const spec of node.specifiers) {
          if (t.isImportDefaultSpecifier(spec)) {
            symbols.push({
              local: spec.local.name,
              imported: "default",
              style: "default",
            });
          } else if (t.isImportNamespaceSpecifier(spec)) {
            symbols.push({
              local: spec.local.name,
              imported: "*",
              style: "namespace",
            });
          } else if (t.isImportSpecifier(spec)) {
            const importedName = t.isIdentifier(spec.imported)
              ? spec.imported.name
              : spec.imported.value;
            symbols.push({
              local: spec.local.name,
              imported: importedName,
              style: "named",
            });
          }
        }
      }

      dependencies.push({
        specifier,
        kind: "import",
        classification: classifySpecifier(specifier, knownExternalPackages),
        importedSymbols: symbols,
        isTypeOnly: node.importKind === "type",
        resolvedFilePath: null,
        line: node.loc?.start.line ?? 1,
      });
    },

    ExportNamedDeclaration(path) {
      const node = path.node;
      if (!node.source) return;
      const specifier = node.source.value;
      const symbols: DependencyInfo["importedSymbols"] = [];

      for (const spec of node.specifiers) {
        if (t.isExportSpecifier(spec)) {
          const exportedName = t.isIdentifier(spec.exported)
            ? spec.exported.name
            : spec.exported.value;
          symbols.push({
            local: spec.local.name,
            imported: exportedName,
            style: "named",
          });
        } else if (t.isExportNamespaceSpecifier(spec)) {
          symbols.push({
            local: spec.exported.name,
            imported: "*",
            style: "namespace",
          });
        }
      }

      dependencies.push({
        specifier,
        kind: "export_from",
        classification: classifySpecifier(specifier, knownExternalPackages),
        importedSymbols: symbols,
        isTypeOnly: node.exportKind === "type",
        resolvedFilePath: null,
        line: node.loc?.start.line ?? 1,
      });
    },

    ExportAllDeclaration(path) {
      const node = path.node;
      const specifier = node.source.value;
      dependencies.push({
        specifier,
        kind: "export_from",
        classification: classifySpecifier(specifier, knownExternalPackages),
        importedSymbols: [{ local: "*", imported: "*", style: "namespace" }],
        isTypeOnly: node.exportKind === "type",
        resolvedFilePath: null,
        line: node.loc?.start.line ?? 1,
      });
    },

    CallExpression(path) {
      const node = path.node;
      const isRequire = t.isIdentifier(node.callee, { name: "require" });
      const isDynamicImport = t.isImport(node.callee);

      if (!isRequire && !isDynamicImport) return;

      const firstArg = node.arguments[0];
      const isStaticString = firstArg && t.isStringLiteral(firstArg);
      const specifier = isStaticString ? firstArg.value : "<dynamic>";

      const symbols: DependencyInfo["importedSymbols"] = [];
      const parent = path.parentPath?.node;
      if (isRequire && parent && t.isVariableDeclarator(parent)) {
        if (t.isIdentifier(parent.id)) {
          symbols.push({ local: parent.id.name, imported: "default", style: "default" });
        } else if (t.isObjectPattern(parent.id)) {
          for (const prop of parent.id.properties) {
            if (t.isObjectProperty(prop) && t.isIdentifier(prop.key)) {
              const local = t.isIdentifier(prop.value) ? prop.value.name : prop.key.name;
              symbols.push({ local, imported: prop.key.name, style: "named" });
            }
          }
        }
      }

      dependencies.push({
        specifier,
        kind: isRequire ? "require" : "dynamic_import",
        classification: isStaticString
          ? classifySpecifier(specifier, knownExternalPackages)
          : "unresolved",
        importedSymbols: symbols,
        isTypeOnly: false,
        resolvedFilePath: null,
        line: node.loc?.start.line ?? 1,
      });
    },
  });

  const imports = dependencies.filter((d) => d.kind === "import" || d.kind === "require" || d.kind === "dynamic_import");
  return { imports, dependencies };
}
