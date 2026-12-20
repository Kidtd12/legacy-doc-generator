import traverse, { type NodePath } from "@babel/traverse";
import * as t from "@babel/types";
import {
  computeComplexityScore,
  extractLeadingDocblock,
  extractParameterInfo,
  extractReturnTypeText,
  extractTypeAnnotationText,
  getNodeLocation,
  getPropertyKeyName,
  sliceSourceNode,
} from "@/lib/analyzer/adapters/js-ts/ast-utils";
import type {
  ClassInfo,
  ClassPropertyInfo,
  EnumInfo,
  FunctionInfo,
  InterfaceInfo,
  NamespaceInfo,
  TypeAliasInfo,
} from "@/lib/analyzer/types";

const ANONYMOUS_NAME = "<anonymous>";

const traverseAst: typeof traverse =
  typeof traverse === "function"
    ? traverse
    : (traverse as unknown as { default: typeof traverse }).default;

interface ExportIndex {
  named: Set<string>;
  defaultNames: Set<string>;
}

function collectOopExportIndex(ast: t.File): ExportIndex {
  const named = new Set<string>();
  const defaultNames = new Set<string>();

  for (const stmt of ast.program.body) {
    if (t.isExportNamedDeclaration(stmt) && !stmt.source) {
      if (stmt.declaration) {
        if (
          (t.isClassDeclaration(stmt.declaration) ||
            t.isTSInterfaceDeclaration(stmt.declaration) ||
            t.isTSTypeAliasDeclaration(stmt.declaration) ||
            t.isTSEnumDeclaration(stmt.declaration)) &&
          stmt.declaration.id
        ) {
          named.add(stmt.declaration.id.name);
        } else if (t.isTSModuleDeclaration(stmt.declaration) && t.isIdentifier(stmt.declaration.id)) {
          named.add(stmt.declaration.id.name);
        }
      }
      for (const spec of stmt.specifiers) {
        if (t.isExportSpecifier(spec)) named.add(spec.local.name);
      }
    } else if (t.isExportDefaultDeclaration(stmt)) {
      if (t.isIdentifier(stmt.declaration)) {
        defaultNames.add(stmt.declaration.name);
      }
    } else if (t.isExpressionStatement(stmt) && t.isAssignmentExpression(stmt.expression)) {
      const { left, right } = stmt.expression;
      if (
        t.isMemberExpression(left) &&
        t.isIdentifier(left.object, { name: "module" }) &&
        t.isIdentifier(left.property, { name: "exports" })
      ) {
        if (t.isIdentifier(right)) {
          named.add(right.name);
          defaultNames.add(right.name);
        } else if (t.isObjectExpression(right)) {
          for (const prop of right.properties) {
            if (t.isObjectProperty(prop) && t.isIdentifier(prop.value)) {
              named.add(prop.value.name);
            }
          }
        }
      } else if (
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

function getDirectExportStatus(path: NodePath): {
  isExported: boolean;
  isDefaultExport: boolean;
  docAnchor: t.Node;
} {
  const parent = path.parentPath?.node;
  if (parent && t.isExportDefaultDeclaration(parent)) {
    return { isExported: true, isDefaultExport: true, docAnchor: parent };
  }
  if (parent && t.isExportNamedDeclaration(parent)) {
    return { isExported: true, isDefaultExport: false, docAnchor: parent };
  }
  return { isExported: false, isDefaultExport: false, docAnchor: path.node };
}

function extractDecorators(
  decorators: ReadonlyArray<t.Decorator> | null | undefined,
  source: string
): string[] {
  if (!decorators || decorators.length === 0) return [];
  return decorators
    .map((dec) => sliceSourceNode(source, dec.expression, 120))
    .filter((item): item is string => Boolean(item));
}

function mapPropertyVisibility(
  accessibility: "public" | "protected" | "private" | null | undefined,
  isPrivateName: boolean
): ClassPropertyInfo["visibility"] {
  if (isPrivateName || accessibility === "private") return "private";
  if (accessibility === "protected") return "protected";
  return "public";
}

function extractClassMembers(
  classNode: t.ClassDeclaration | t.ClassExpression,
  className: string,
  source: string
): { properties: ClassPropertyInfo[]; methods: FunctionInfo[] } {
  const properties: ClassPropertyInfo[] = [];
  const methods: FunctionInfo[] = [];

  for (const member of classNode.body.body) {
    if (t.isClassProperty(member)) {
      const name = getPropertyKeyName(member.key, Boolean(member.computed)) ?? ANONYMOUS_NAME;
      properties.push({
        name,
        type: extractTypeAnnotationText(member.typeAnnotation, source),
        visibility: mapPropertyVisibility(member.accessibility, false),
        isStatic: Boolean(member.static),
        isReadonly: Boolean(member.readonly),
        isOptional: Boolean(member.optional),
        startLine: member.loc?.start.line ?? 1,
      });
    } else if (t.isClassPrivateProperty(member)) {
      const name = getPropertyKeyName(member.key, false) ?? ANONYMOUS_NAME;
      properties.push({
        name,
        type: extractTypeAnnotationText(member.typeAnnotation, source),
        visibility: "private",
        isStatic: Boolean(member.static),
        isReadonly: false,
        isOptional: Boolean(member.optional),
        startLine: member.loc?.start.line ?? 1,
      });
    } else if (t.isClassMethod(member)) {
      const rawName = getPropertyKeyName(member.key, Boolean(member.computed));
      const methodName = member.kind === "constructor" ? "constructor" : rawName ?? ANONYMOUS_NAME;
      const loc = getNodeLocation(member);

      // TypeScript constructor parameter properties also declare class fields.
      if (member.kind === "constructor") {
        for (const param of member.params) {
          if (t.isTSParameterProperty(param)) {
            const paramInfo = extractParameterInfo(param.parameter, source);
            properties.push({
              name: paramInfo.name,
              type: paramInfo.type,
              visibility: mapPropertyVisibility(param.accessibility, false),
              isStatic: false,
              isReadonly: Boolean(param.readonly),
              isOptional: paramInfo.isOptional,
              startLine: param.loc?.start.line ?? loc.startLine,
            });
          }
        }
      }

      methods.push({
        name: methodName,
        kind: member.kind === "constructor" ? "constructor" : "method",
        parentName: className,
        nestingPath: [className],
        parameters: member.params.map((p) => extractParameterInfo(p, source)),
        returnType:
          member.kind === "constructor" ? null : extractReturnTypeText(member, source),
        isAsync: Boolean(member.async),
        isGenerator: Boolean(member.generator),
        isExported: false,
        isDefaultExport: false,
        isStatic: Boolean(member.static),
        visibility: mapPropertyVisibility(member.accessibility, false),
        ...loc,
        docblock: extractLeadingDocblock(member),
        complexityScore: computeComplexityScore(member.body),
      });
    } else if (t.isClassPrivateMethod(member)) {
      const methodName = getPropertyKeyName(member.key, false) ?? ANONYMOUS_NAME;
      const loc = getNodeLocation(member);

      methods.push({
        name: methodName,
        kind: "method",
        parentName: className,
        nestingPath: [className],
        parameters: member.params.map((p) => extractParameterInfo(p, source)),
        returnType: extractReturnTypeText(member, source),
        isAsync: Boolean(member.async),
        isGenerator: Boolean(member.generator),
        isExported: false,
        isDefaultExport: false,
        isStatic: Boolean(member.static),
        visibility: "private",
        ...loc,
        docblock: extractLeadingDocblock(member),
        complexityScore: computeComplexityScore(member.body),
      });
    }
  }

  return { properties, methods };
}

export interface ExtractedOopResult {
  classes: ClassInfo[];
  interfaces: InterfaceInfo[];
  typeAliases: TypeAliasInfo[];
  enums: EnumInfo[];
  namespaces: NamespaceInfo[];
}

export function extractClassesAndTypes(ast: t.File, source: string): ExtractedOopResult {
  const classes: ClassInfo[] = [];
  const interfaces: InterfaceInfo[] = [];
  const typeAliases: TypeAliasInfo[] = [];
  const enums: EnumInfo[] = [];
  const namespaces: NamespaceInfo[] = [];

  const exportsIndex = collectOopExportIndex(ast);

  function handleClass(path: NodePath<t.ClassDeclaration | t.ClassExpression>) {
    const node = path.node;
    let name = node.id?.name ?? ANONYMOUS_NAME;
    const direct = getDirectExportStatus(path);
    const parent = path.parentPath?.node;

    // Infer name for `const Foo = class {}` or `exports.Foo = class {}`.
    if (name === ANONYMOUS_NAME && parent) {
      if (t.isVariableDeclarator(parent) && t.isIdentifier(parent.id)) {
        name = parent.id.name;
      } else if (
        t.isAssignmentExpression(parent) &&
        t.isMemberExpression(parent.left) &&
        t.isIdentifier(parent.left.object, { name: "exports" })
      ) {
        name = getPropertyKeyName(parent.left.property, parent.left.computed) ?? ANONYMOUS_NAME;
      }
    }

    const isCjsExport =
      parent !== undefined &&
      t.isAssignmentExpression(parent) &&
      t.isMemberExpression(parent.left) &&
      (t.isIdentifier(parent.left.object, { name: "exports" }) ||
        (t.isIdentifier(parent.left.object, { name: "module" }) &&
          t.isIdentifier(parent.left.property, { name: "exports" })));

    const isExported =
      direct.isExported ||
      isCjsExport ||
      (name !== ANONYMOUS_NAME && exportsIndex.named.has(name)) ||
      (name !== ANONYMOUS_NAME && exportsIndex.defaultNames.has(name));

    const isDefaultExport =
      direct.isDefaultExport || (name !== ANONYMOUS_NAME && exportsIndex.defaultNames.has(name));

    const extendsName = node.superClass
      ? sliceSourceNode(source, node.superClass, 160)
      : null;

    const implementsNames: string[] = [];
    if (Array.isArray(node.implements)) {
      for (const impl of node.implements) {
        const sliced = sliceSourceNode(source, impl, 160);
        if (sliced) implementsNames.push(sliced);
      }
    }

    const { properties, methods } = extractClassMembers(node, name, source);
    const loc = getNodeLocation(node);
    const isAbstract = Boolean((node as t.ClassDeclaration & { abstract?: boolean }).abstract);

    classes.push({
      name,
      isExported,
      isDefaultExport,
      isAbstract,
      extendsName,
      implementsNames,
      decorators: extractDecorators(node.decorators, source),
      properties,
      methods,
      ...loc,
      docblock: extractLeadingDocblock(direct.docAnchor) ?? extractLeadingDocblock(node),
    });
  }

  traverseAst(ast, {
    ClassDeclaration: handleClass,
    ClassExpression: handleClass,

    TSInterfaceDeclaration(path) {
      const node = path.node;
      const name = node.id.name;
      const direct = getDirectExportStatus(path);
      const isExported = direct.isExported || exportsIndex.named.has(name);
      const extendsNames = (node.extends ?? [])
        .map((ext) => sliceSourceNode(source, ext, 160))
        .filter((s): s is string => Boolean(s));

      const properties: InterfaceInfo["properties"] = [];
      const methods: InterfaceInfo["methods"] = [];

      for (const member of node.body.body) {
        if (t.isTSPropertySignature(member)) {
          const propName =
            getPropertyKeyName(member.key, Boolean(member.computed)) ?? ANONYMOUS_NAME;
          properties.push({
            name: propName,
            type: extractTypeAnnotationText(member.typeAnnotation, source),
            isOptional: Boolean(member.optional),
            startLine: member.loc?.start.line ?? 1,
          });
        } else if (t.isTSMethodSignature(member)) {
          const methodName =
            getPropertyKeyName(member.key, Boolean(member.computed)) ?? ANONYMOUS_NAME;
          methods.push({
            name: methodName,
            parameters: member.parameters.map((p) => extractParameterInfo(p, source)),
            returnType: extractTypeAnnotationText(member.typeAnnotation, source),
            startLine: member.loc?.start.line ?? 1,
          });
        }
      }

      interfaces.push({
        name,
        isExported,
        extendsNames,
        properties,
        methods,
        startLine: node.loc?.start.line ?? 1,
        endLine: node.loc?.end.line ?? node.loc?.start.line ?? 1,
        docblock: extractLeadingDocblock(direct.docAnchor) ?? extractLeadingDocblock(node),
      });
    },

    TSTypeAliasDeclaration(path) {
      const node = path.node;
      const name = node.id.name;
      const direct = getDirectExportStatus(path);
      typeAliases.push({
        name,
        definition: sliceSourceNode(source, node.typeAnnotation, 300),
        isExported: direct.isExported || exportsIndex.named.has(name),
        startLine: node.loc?.start.line ?? 1,
        endLine: node.loc?.end.line ?? node.loc?.start.line ?? 1,
      });
    },

    TSEnumDeclaration(path) {
      const node = path.node;
      const name = node.id.name;
      const direct = getDirectExportStatus(path);
      enums.push({
        name,
        isExported: direct.isExported || exportsIndex.named.has(name),
        members: node.members.map((m) => ({
          name: t.isIdentifier(m.id) ? m.id.name : sliceSourceNode(source, m.id, 80) ?? ANONYMOUS_NAME,
          value: m.initializer ? sliceSourceNode(source, m.initializer, 120) : null,
        })),
        startLine: node.loc?.start.line ?? 1,
        endLine: node.loc?.end.line ?? node.loc?.start.line ?? 1,
      });
    },

    TSModuleDeclaration(path) {
      const node = path.node;
      const name = t.isIdentifier(node.id) ? node.id.name : sliceSourceNode(source, node.id, 120) ?? ANONYMOUS_NAME;
      const direct = getDirectExportStatus(path);
      namespaces.push({
        name,
        isExported: direct.isExported || exportsIndex.named.has(name),
        startLine: node.loc?.start.line ?? 1,
        endLine: node.loc?.end.line ?? node.loc?.start.line ?? 1,
      });
    },
  });

  return { classes, interfaces, typeAliases, enums, namespaces };
}
