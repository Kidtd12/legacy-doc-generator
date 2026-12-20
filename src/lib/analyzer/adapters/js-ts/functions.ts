import traverse, { type NodePath } from "@babel/traverse";
import * as t from "@babel/types";
import type { FunctionInfo } from "@/lib/analyzer/types";
import {
  computeComplexityScore,
  extractLeadingDocblock,
  extractParameterInfo,
  extractReturnTypeText,
  getNodeLocation,
  getPropertyKeyName,
} from "@/lib/analyzer/adapters/js-ts/ast-utils";

const ANONYMOUS_NAME = "<anonymous>";

// Handle ESM/CJS default interop cleanly across tsx and Next.js Turbopack.
const traverseAst: typeof traverse =
  typeof traverse === "function"
    ? traverse
    : (traverse as unknown as { default: typeof traverse }).default;

interface ExportIndex {
  named: Set<string>;
  defaultNames: Set<string>;
}

/**
 * First pass collects deferred ESM/CommonJS export bindings so declarations like
 * `function foo() {} export { foo };` or `export default foo;` are marked accurately.
 */
function collectExportIndex(ast: t.File): ExportIndex {
  const named = new Set<string>();
  const defaultNames = new Set<string>();

  for (const stmt of ast.program.body) {
    if (t.isExportNamedDeclaration(stmt) && !stmt.source) {
      if (stmt.declaration) {
        if (t.isFunctionDeclaration(stmt.declaration) && stmt.declaration.id) {
          named.add(stmt.declaration.id.name);
        } else if (t.isVariableDeclaration(stmt.declaration)) {
          for (const decl of stmt.declaration.declarations) {
            if (t.isIdentifier(decl.id)) named.add(decl.id.name);
          }
        }
      }
      for (const spec of stmt.specifiers) {
        if (t.isExportSpecifier(spec)) {
          named.add(spec.local.name);
        }
      }
    } else if (t.isExportDefaultDeclaration(stmt)) {
      if (t.isIdentifier(stmt.declaration)) {
        defaultNames.add(stmt.declaration.name);
      }
    } else if (t.isExpressionStatement(stmt) && t.isAssignmentExpression(stmt.expression)) {
      const { left, right } = stmt.expression;
      // CommonJS: module.exports = foo / module.exports = { foo, bar }
      if (
        t.isMemberExpression(left) &&
        t.isIdentifier(left.object, { name: "module" }) &&
        t.isIdentifier(left.property, { name: "exports" })
      ) {
        if (t.isIdentifier(right)) {
          defaultNames.add(right.name);
          named.add(right.name);
        } else if (t.isObjectExpression(right)) {
          for (const prop of right.properties) {
            if (t.isObjectProperty(prop) && t.isIdentifier(prop.value)) {
              named.add(prop.value.name);
            }
          }
        }
      }
      // CommonJS: exports.foo = foo
      if (
        t.isMemberExpression(left) &&
        t.isIdentifier(left.object, { name: "exports" }) &&
        t.isIdentifier(right)
      ) {
        named.add(right.name);
      }
    }
  }

  return { named, defaultNames };
}

function getParentScopeInfo(path: NodePath): {
  parentName: string | null;
  nestingPath: string[];
} {
  const names: string[] = [];
  let cursor: NodePath | null = path.parentPath;

  while (cursor) {
    const node = cursor.node;
    if (t.isClassDeclaration(node) || t.isClassExpression(node)) {
      names.push(node.id?.name ?? ANONYMOUS_NAME);
    } else if (t.isFunctionDeclaration(node)) {
      names.push(node.id?.name ?? ANONYMOUS_NAME);
    } else if (t.isClassMethod(node) || t.isClassPrivateMethod(node)) {
      names.push(getPropertyKeyName(node.key, Boolean(node.computed)) ?? ANONYMOUS_NAME);
    } else if (t.isObjectMethod(node)) {
      names.push(getPropertyKeyName(node.key, Boolean(node.computed)) ?? ANONYMOUS_NAME);
    } else if (t.isArrowFunctionExpression(node) || t.isFunctionExpression(node)) {
      const inferred = inferExpressionFunctionName(cursor);
      names.push(inferred.name);
    }
    cursor = cursor.parentPath;
  }

  const nestingPath = names.reverse();
  const parentName = nestingPath.length > 0 ? nestingPath[nestingPath.length - 1] : null;
  return { parentName, nestingPath };
}

function inferExpressionFunctionName(path: NodePath): {
  name: string;
  isCommonJsExport: boolean;
  isDefaultCommonJsExport: boolean;
  docAnchor: t.Node;
} {
  const parent = path.parentPath?.node;

  if (parent && t.isVariableDeclarator(parent) && t.isIdentifier(parent.id)) {
    const declNode = path.parentPath?.parentPath?.node;
    return {
      name: parent.id.name,
      isCommonJsExport: false,
      isDefaultCommonJsExport: false,
      docAnchor: declNode && t.isVariableDeclaration(declNode) ? declNode : parent,
    };
  }

  if (parent && t.isObjectProperty(parent)) {
    const keyName = getPropertyKeyName(parent.key, parent.computed);
    return {
      name: keyName ?? ANONYMOUS_NAME,
      isCommonJsExport: false,
      isDefaultCommonJsExport: false,
      docAnchor: parent,
    };
  }

  if (parent && t.isClassProperty(parent)) {
    const keyName = getPropertyKeyName(parent.key, parent.computed);
    return {
      name: keyName ?? ANONYMOUS_NAME,
      isCommonJsExport: false,
      isDefaultCommonJsExport: false,
      docAnchor: parent,
    };
  }

  if (parent && t.isAssignmentExpression(parent) && parent.right === path.node) {
    if (t.isIdentifier(parent.left)) {
      return {
        name: parent.left.name,
        isCommonJsExport: false,
        isDefaultCommonJsExport: false,
        docAnchor: parent,
      };
    }
    if (t.isMemberExpression(parent.left)) {
      const obj = parent.left.object;
      const propName = getPropertyKeyName(parent.left.property, parent.left.computed);

      // module.exports = function() {}
      if (t.isIdentifier(obj, { name: "module" }) && propName === "exports") {
        return {
          name: ANONYMOUS_NAME,
          isCommonJsExport: true,
          isDefaultCommonJsExport: true,
          docAnchor: path.parentPath?.parentPath?.node ?? parent,
        };
      }
      // exports.foo = () => {}
      if (t.isIdentifier(obj, { name: "exports" }) && propName) {
        return {
          name: propName,
          isCommonJsExport: true,
          isDefaultCommonJsExport: false,
          docAnchor: path.parentPath?.parentPath?.node ?? parent,
        };
      }
      // module.exports.foo = () => {}
      if (
        t.isMemberExpression(obj) &&
        t.isIdentifier(obj.object, { name: "module" }) &&
        t.isIdentifier(obj.property, { name: "exports" }) &&
        propName
      ) {
        return {
          name: propName,
          isCommonJsExport: true,
          isDefaultCommonJsExport: false,
          docAnchor: path.parentPath?.parentPath?.node ?? parent,
        };
      }

      return {
        name: propName ?? ANONYMOUS_NAME,
        isCommonJsExport: false,
        isDefaultCommonJsExport: false,
        docAnchor: parent,
      };
    }
  }

  if (parent && t.isFunctionExpression(path.node) && path.node.id) {
    return {
      name: path.node.id.name,
      isCommonJsExport: false,
      isDefaultCommonJsExport: false,
      docAnchor: path.node,
    };
  }

  return {
    name: ANONYMOUS_NAME,
    isCommonJsExport: false,
    isDefaultCommonJsExport: false,
    docAnchor: path.node,
  };
}

function isDirectEsmExport(path: NodePath): { isExported: boolean; isDefault: boolean } {
  const parent = path.parentPath?.node;
  if (parent && t.isExportDefaultDeclaration(parent)) {
    return { isExported: true, isDefault: true };
  }
  if (parent && t.isExportNamedDeclaration(parent)) {
    return { isExported: true, isDefault: false };
  }

  // Variable declaration: export const fn = () => {}
  if (parent && t.isVariableDeclarator(parent)) {
    const varDecl = path.parentPath?.parentPath;
    if (varDecl?.parentPath?.node && t.isExportNamedDeclaration(varDecl.parentPath.node)) {
      return { isExported: true, isDefault: false };
    }
  }

  return { isExported: false, isDefault: false };
}

function mapVisibility(
  accessibility: "public" | "protected" | "private" | null | undefined,
  isPrivateName: boolean,
  isNested: boolean
): FunctionInfo["visibility"] {
  if (isPrivateName || accessibility === "private") return "private";
  if (accessibility === "protected") return "protected";
  if (accessibility === "public") return "public";
  return isNested ? "internal" : "public";
}

export interface ExtractedFunctionsResult {
  functions: FunctionInfo[];
  methods: FunctionInfo[];
}

export function extractFunctionsAndMethods(
  ast: t.File,
  source: string
): ExtractedFunctionsResult {
  const functions: FunctionInfo[] = [];
  const methods: FunctionInfo[] = [];
  const exportsIndex = collectExportIndex(ast);

  traverseAst(ast, {
    FunctionDeclaration(path) {
      const node = path.node;
      const name = node.id?.name ?? ANONYMOUS_NAME;
      const scope = getParentScopeInfo(path);
      const isTopLevel = scope.nestingPath.length === 0;
      const directExport = isDirectEsmExport(path);
      const deferredNamed = isTopLevel && name !== ANONYMOUS_NAME && exportsIndex.named.has(name);
      const deferredDefault =
        isTopLevel && name !== ANONYMOUS_NAME && exportsIndex.defaultNames.has(name);
      const isExported = directExport.isExported || deferredNamed || deferredDefault;
      const isDefaultExport = directExport.isDefault || deferredDefault;
      const docAnchor =
        directExport.isExported && path.parentPath?.node ? path.parentPath.node : node;
      const loc = getNodeLocation(node);

      functions.push({
        name,
        kind: "function",
        parentName: scope.parentName,
        nestingPath: scope.nestingPath,
        parameters: node.params.map((p) => extractParameterInfo(p, source)),
        returnType: extractReturnTypeText(node, source),
        isAsync: Boolean(node.async),
        isGenerator: Boolean(node.generator),
        isExported,
        isDefaultExport,
        isStatic: false,
        visibility: isExported ? "public" : "internal",
        ...loc,
        docblock: extractLeadingDocblock(docAnchor) ?? extractLeadingDocblock(node),
        complexityScore: computeComplexityScore(node.body),
      });
    },

    ArrowFunctionExpression(path) {
      const node = path.node;
      const scope = getParentScopeInfo(path);
      const inferred = inferExpressionFunctionName(path);
      const isTopLevel = scope.nestingPath.length === 0;
      const directExport = isDirectEsmExport(path);
      const deferredNamed =
        isTopLevel && inferred.name !== ANONYMOUS_NAME && exportsIndex.named.has(inferred.name);
      const deferredDefault =
        isTopLevel &&
        inferred.name !== ANONYMOUS_NAME &&
        exportsIndex.defaultNames.has(inferred.name);
      const isExported =
        directExport.isExported ||
        inferred.isCommonJsExport ||
        deferredNamed ||
        deferredDefault;
      const isDefaultExport =
        directExport.isDefault || inferred.isDefaultCommonJsExport || deferredDefault;
      const loc = getNodeLocation(node);

      functions.push({
        name: inferred.name,
        kind: "arrow_function",
        parentName: scope.parentName,
        nestingPath: scope.nestingPath,
        parameters: node.params.map((p) => extractParameterInfo(p, source)),
        returnType: extractReturnTypeText(node, source),
        isAsync: Boolean(node.async),
        isGenerator: false,
        isExported,
        isDefaultExport,
        isStatic: false,
        visibility: isExported ? "public" : "internal",
        ...loc,
        docblock:
          extractLeadingDocblock(inferred.docAnchor) ?? extractLeadingDocblock(node),
        complexityScore: computeComplexityScore(node.body),
      });
    },

    FunctionExpression(path) {
      const node = path.node;
      const scope = getParentScopeInfo(path);
      const inferred = inferExpressionFunctionName(path);
      const isTopLevel = scope.nestingPath.length === 0;
      const directExport = isDirectEsmExport(path);
      const deferredNamed =
        isTopLevel && inferred.name !== ANONYMOUS_NAME && exportsIndex.named.has(inferred.name);
      const deferredDefault =
        isTopLevel &&
        inferred.name !== ANONYMOUS_NAME &&
        exportsIndex.defaultNames.has(inferred.name);
      const isExported =
        directExport.isExported ||
        inferred.isCommonJsExport ||
        deferredNamed ||
        deferredDefault;
      const isDefaultExport =
        directExport.isDefault || inferred.isDefaultCommonJsExport || deferredDefault;
      const loc = getNodeLocation(node);

      functions.push({
        name: inferred.name,
        kind: "function_expression",
        parentName: scope.parentName,
        nestingPath: scope.nestingPath,
        parameters: node.params.map((p) => extractParameterInfo(p, source)),
        returnType: extractReturnTypeText(node, source),
        isAsync: Boolean(node.async),
        isGenerator: Boolean(node.generator),
        isExported,
        isDefaultExport,
        isStatic: false,
        visibility: isExported ? "public" : "internal",
        ...loc,
        docblock:
          extractLeadingDocblock(inferred.docAnchor) ?? extractLeadingDocblock(node),
        complexityScore: computeComplexityScore(node.body),
      });
    },

    ClassMethod(path) {
      const node = path.node;
      const scope = getParentScopeInfo(path);
      const rawName = getPropertyKeyName(node.key, node.computed);
      const name = node.kind === "constructor" ? "constructor" : rawName ?? ANONYMOUS_NAME;
      const loc = getNodeLocation(node);

      methods.push({
        name,
        kind: node.kind === "constructor" ? "constructor" : "method",
        parentName: scope.parentName,
        nestingPath: scope.nestingPath,
        parameters: node.params.map((p) => extractParameterInfo(p, source)),
        returnType:
          node.kind === "constructor" ? null : extractReturnTypeText(node, source),
        isAsync: Boolean(node.async),
        isGenerator: Boolean(node.generator),
        isExported: false,
        isDefaultExport: false,
        isStatic: Boolean(node.static),
        visibility: mapVisibility(node.accessibility, false, false),
        ...loc,
        docblock: extractLeadingDocblock(node),
        complexityScore: computeComplexityScore(node.body),
      });
    },

    ClassPrivateMethod(path) {
      const node = path.node;
      const scope = getParentScopeInfo(path);
      const name = getPropertyKeyName(node.key, false) ?? ANONYMOUS_NAME;
      const loc = getNodeLocation(node);

      methods.push({
        name,
        kind: "method",
        parentName: scope.parentName,
        nestingPath: scope.nestingPath,
        parameters: node.params.map((p) => extractParameterInfo(p, source)),
        returnType: extractReturnTypeText(node, source),
        isAsync: Boolean(node.async),
        isGenerator: Boolean(node.generator),
        isExported: false,
        isDefaultExport: false,
        isStatic: Boolean(node.static),
        visibility: mapVisibility(node.accessibility, true, false),
        ...loc,
        docblock: extractLeadingDocblock(node),
        complexityScore: computeComplexityScore(node.body),
      });
    },

    ObjectMethod(path) {
      const node = path.node;
      const scope = getParentScopeInfo(path);
      const name = getPropertyKeyName(node.key, node.computed) ?? ANONYMOUS_NAME;
      const loc = getNodeLocation(node);

      methods.push({
        name,
        kind: "method",
        parentName: scope.parentName,
        nestingPath: scope.nestingPath,
        parameters: node.params.map((p) => extractParameterInfo(p, source)),
        returnType: extractReturnTypeText(node, source),
        isAsync: Boolean(node.async),
        isGenerator: Boolean(node.generator),
        isExported: false,
        isDefaultExport: false,
        isStatic: false,
        visibility: "public",
        ...loc,
        docblock: extractLeadingDocblock(node),
        complexityScore: computeComplexityScore(node.body),
      });
    },
  });

  return { functions, methods };
}
