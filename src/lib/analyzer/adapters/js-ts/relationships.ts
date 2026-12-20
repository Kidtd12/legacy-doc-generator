import traverse, { type NodePath } from "@babel/traverse";
import * as t from "@babel/types";
import {
  getPropertyKeyName,
  sliceSourceNode,
} from "@/lib/analyzer/adapters/js-ts/ast-utils";
import type {
  ClassInfo,
  DependencyInfo,
  FunctionInfo,
  InterfaceInfo,
  RelationshipInfo,
  RelationshipType,
} from "@/lib/analyzer/types";

const ANONYMOUS_NAME = "<anonymous>";

const traverseAst: typeof traverse =
  typeof traverse === "function"
    ? traverse
    : (traverse as unknown as { default: typeof traverse }).default;

interface EnclosingSymbol {
  name: string;
  kind: RelationshipInfo["sourceKind"];
}

function getEnclosingSymbol(path: NodePath, filePath: string): EnclosingSymbol {
  let cursor: NodePath | null = path.parentPath;

  while (cursor) {
    const node = cursor.node;
    if (t.isFunctionDeclaration(node)) {
      return { name: node.id?.name ?? ANONYMOUS_NAME, kind: "function" };
    }
    if (t.isClassMethod(node)) {
      const name =
        node.kind === "constructor"
          ? "constructor"
          : getPropertyKeyName(node.key, Boolean(node.computed)) ?? ANONYMOUS_NAME;
      return {
        name,
        kind: node.kind === "constructor" ? "constructor" : "method",
      };
    }
    if (t.isClassPrivateMethod(node)) {
      return {
        name: getPropertyKeyName(node.key, false) ?? ANONYMOUS_NAME,
        kind: "method",
      };
    }
    if (t.isObjectMethod(node)) {
      return {
        name: getPropertyKeyName(node.key, Boolean(node.computed)) ?? ANONYMOUS_NAME,
        kind: "method",
      };
    }
    if (t.isArrowFunctionExpression(node) || t.isFunctionExpression(node)) {
      const p = cursor.parentPath?.node;
      if (p && t.isVariableDeclarator(p) && t.isIdentifier(p.id)) {
        return { name: p.id.name, kind: "function" };
      }
      if (p && t.isObjectProperty(p)) {
        return {
          name: getPropertyKeyName(p.key, Boolean(p.computed)) ?? ANONYMOUS_NAME,
          kind: "function",
        };
      }
      if (t.isFunctionExpression(node) && node.id) {
        return { name: node.id.name, kind: "function" };
      }
      return { name: ANONYMOUS_NAME, kind: "function" };
    }
    if (t.isClassDeclaration(node) || t.isClassExpression(node)) {
      return { name: node.id?.name ?? ANONYMOUS_NAME, kind: "class" };
    }
    cursor = cursor.parentPath;
  }

  return { name: filePath, kind: "file" };
}

function getEnclosingClassMethodNames(path: NodePath): Set<string> {
  const names = new Set<string>();
  let cursor: NodePath | null = path.parentPath;
  while (cursor) {
    if (t.isClassDeclaration(cursor.node) || t.isClassExpression(cursor.node)) {
      for (const member of cursor.node.body.body) {
        if (t.isClassMethod(member) || t.isClassPrivateMethod(member)) {
          const n = getPropertyKeyName(member.key, Boolean(member.computed));
          if (n) names.add(n);
        }
      }
      break;
    }
    cursor = cursor.parentPath;
  }
  return names;
}

export function extractRelationships(input: {
  ast: t.File;
  source: string;
  filePath: string;
  functions: ReadonlyArray<FunctionInfo>;
  methods: ReadonlyArray<FunctionInfo>;
  classes: ReadonlyArray<ClassInfo>;
  interfaces: ReadonlyArray<InterfaceInfo>;
  dependencies: ReadonlyArray<DependencyInfo>;
}): RelationshipInfo[] {
  const relationships: RelationshipInfo[] = [];
  const seen = new Set<string>();

  function addEdge(
    sourceName: string,
    sourceKind: RelationshipInfo["sourceKind"],
    targetName: string,
    relationshipType: RelationshipType,
    isResolved: boolean,
    line: number
  ) {
    if (!targetName) return;
    const key = `${sourceKind}:${sourceName}|${relationshipType}|${targetName}`;
    if (seen.has(key)) return;
    seen.add(key);
    relationships.push({
      sourceName,
      sourceKind,
      targetName,
      relationshipType,
      isResolved,
      line,
    });
  }

  // Known local & imported symbols for honest `isResolved` classification
  const localSymbols = new Set<string>();
  for (const fn of input.functions) {
    if (fn.name !== ANONYMOUS_NAME) localSymbols.add(fn.name);
  }
  for (const cls of input.classes) {
    if (cls.name !== ANONYMOUS_NAME) localSymbols.add(cls.name);
  }
  for (const iface of input.interfaces) {
    localSymbols.add(iface.name);
  }

  const importedSymbols = new Set<string>();
  for (const dep of input.dependencies) {
    for (const sym of dep.importedSymbols) {
      if (sym.local && sym.local !== "*") importedSymbols.add(sym.local);
    }
  }

  const isKnownSymbol = (name: string) =>
    localSymbols.has(name) || importedSymbols.has(name);

  // 1. Structural IMPORTS edges (file -> module specifier / resolved file)
  for (const dep of input.dependencies) {
    addEdge(
      input.filePath,
      "file",
      dep.resolvedFilePath ?? dep.specifier,
      "IMPORTS",
      dep.classification !== "unresolved",
      dep.line
    );
  }

  // 2. Class EXTENDS, IMPLEMENTS, and CONTAINS edges
  for (const cls of input.classes) {
    if (cls.extendsName) {
      addEdge(
        cls.name,
        "class",
        cls.extendsName,
        "EXTENDS",
        isKnownSymbol(cls.extendsName.split("<")[0].trim()),
        cls.startLine
      );
    }
    for (const impl of cls.implementsNames) {
      addEdge(
        cls.name,
        "class",
        impl,
        "IMPLEMENTS",
        isKnownSymbol(impl.split("<")[0].trim()),
        cls.startLine
      );
    }
    for (const method of cls.methods) {
      addEdge(cls.name, "class", method.name, "CONTAINS", true, method.startLine);
    }
    for (const prop of cls.properties) {
      addEdge(cls.name, "class", prop.name, "CONTAINS", true, prop.startLine);
    }
  }

  // 3. Interface EXTENDS edges
  for (const iface of input.interfaces) {
    for (const ext of iface.extendsNames) {
      addEdge(
        iface.name,
        "interface",
        ext,
        "EXTENDS",
        isKnownSymbol(ext.split("<")[0].trim()),
        iface.startLine
      );
    }
  }

  // 4. Nested function CONTAINS edges
  for (const fn of input.functions) {
    if (fn.parentName && fn.parentName !== ANONYMOUS_NAME && fn.name !== ANONYMOUS_NAME) {
      addEdge(fn.parentName, "function", fn.name, "CONTAINS", true, fn.startLine);
    }
  }

  // 5. Dynamic AST walk for CALLS & USES (constructors, JSX components, method/function calls)
  traverseAst(input.ast, {
    CallExpression(path) {
      const node = path.node;
      // Ignore require() and dynamic import() since dependencies already track them.
      if (
        (t.isIdentifier(node.callee) && node.callee.name === "require") ||
        t.isImport(node.callee)
      ) {
        return;
      }

      const sourceSym = getEnclosingSymbol(path, input.filePath);
      const line = node.loc?.start.line ?? 1;

      if (t.isIdentifier(node.callee)) {
        const target = node.callee.name;
        addEdge(
          sourceSym.name,
          sourceSym.kind,
          target,
          "CALLS",
          isKnownSymbol(target),
          line
        );
        return;
      }

      if (t.isMemberExpression(node.callee)) {
        if (node.callee.computed) {
          // Dynamic property call: obj[dynamicKey]()
          addEdge(sourceSym.name, sourceSym.kind, "<dynamic>", "CALLS", false, line);
          return;
        }
        const propName = getPropertyKeyName(node.callee.property, false);
        if (t.isThisExpression(node.callee.object) && propName) {
          const classMethods = getEnclosingClassMethodNames(path);
          addEdge(
            sourceSym.name,
            sourceSym.kind,
            `this.${propName}`,
            "CALLS",
            classMethods.has(propName),
            line
          );
          return;
        }
        const calleeText = sliceSourceNode(input.source, node.callee, 120);
        if (calleeText) {
          const rootObj = t.isIdentifier(node.callee.object)
            ? node.callee.object.name
            : null;
          const resolved = rootObj ? isKnownSymbol(rootObj) : false;
          addEdge(sourceSym.name, sourceSym.kind, calleeText, "CALLS", resolved, line);
        }
        return;
      }

      // Anonymous / chained expression call
      addEdge(sourceSym.name, sourceSym.kind, "<dynamic>", "CALLS", false, line);
    },

    NewExpression(path) {
      const node = path.node;
      const sourceSym = getEnclosingSymbol(path, input.filePath);
      const line = node.loc?.start.line ?? 1;

      if (t.isIdentifier(node.callee)) {
        const target = node.callee.name;
        addEdge(
          sourceSym.name,
          sourceSym.kind,
          target,
          "USES",
          isKnownSymbol(target),
          line
        );
      } else {
        const text = sliceSourceNode(input.source, node.callee, 100);
        addEdge(sourceSym.name, sourceSym.kind, text ?? "<dynamic>", "USES", false, line);
      }
    },

    JSXOpeningElement(path) {
      const nameNode = path.node.name;
      if (!t.isJSXIdentifier(nameNode)) return;
      const compName = nameNode.name;
      // Only track custom React components (uppercase first letter), not intrinsic DOM tags (div, span).
      if (!/^[A-Z]/.test(compName)) return;

      const sourceSym = getEnclosingSymbol(path, input.filePath);
      addEdge(
        sourceSym.name,
        sourceSym.kind,
        compName,
        "USES",
        isKnownSymbol(compName),
        path.node.loc?.start.line ?? 1
      );
    },
  });

  return relationships;
}
