import * as t from "@babel/types";
import type { ParameterInfo } from "@/lib/analyzer/types";

const MAX_TYPE_SLICE_LENGTH = 240;

export function sliceSourceNode(
  source: string,
  node: { start?: number | null; end?: number | null } | null | undefined,
  maxLength = MAX_TYPE_SLICE_LENGTH
): string | null {
  if (!node || typeof node.start !== "number" || typeof node.end !== "number") {
    return null;
  }
  const raw = source.slice(node.start, node.end).trim().replace(/\s+/g, " ");
  if (!raw) return null;
  return raw.length > maxLength ? `${raw.slice(0, maxLength - 3)}...` : raw;
}

export function extractTypeAnnotationText(
  typeAnn: t.Node | null | undefined,
  source: string
): string | null {
  if (!typeAnn) return null;
  if (t.isTSTypeAnnotation(typeAnn)) {
    return sliceSourceNode(source, typeAnn.typeAnnotation);
  }
  return sliceSourceNode(source, typeAnn);
}

export function extractParameterInfo(param: t.Node, source: string): ParameterInfo {
  // TypeScript constructor parameter property: constructor(public readonly id: number)
  if (t.isTSParameterProperty(param)) {
    return extractParameterInfo(param.parameter, source);
  }

  if (t.isIdentifier(param)) {
    return {
      name: param.name,
      type: extractTypeAnnotationText(param.typeAnnotation, source),
      defaultValue: null,
      isOptional: Boolean(param.optional),
      isRest: false,
    };
  }

  if (t.isAssignmentPattern(param)) {
    const left = extractParameterInfo(param.left, source);
    return {
      ...left,
      defaultValue: sliceSourceNode(source, param.right, 120),
      isOptional: true,
    };
  }

  if (t.isRestElement(param)) {
    const inner = extractParameterInfo(param.argument, source);
    return {
      name: inner.name.startsWith("...") ? inner.name : `...${inner.name}`,
      type: extractTypeAnnotationText(param.typeAnnotation, source) ?? inner.type,
      defaultValue: null,
      isOptional: false,
      isRest: true,
    };
  }

  if (t.isObjectPattern(param)) {
    return {
      name: sliceSourceNode(source, param, 120) ?? "{...}",
      type: extractTypeAnnotationText(param.typeAnnotation, source),
      defaultValue: null,
      isOptional: Boolean(param.optional),
      isRest: false,
    };
  }

  if (t.isArrayPattern(param)) {
    return {
      name: sliceSourceNode(source, param, 120) ?? "[...]",
      type: extractTypeAnnotationText(param.typeAnnotation, source),
      defaultValue: null,
      isOptional: Boolean(param.optional),
      isRest: false,
    };
  }

  return {
    name: sliceSourceNode(source, param, 80) ?? "<param>",
    type: null,
    defaultValue: null,
    isOptional: false,
    isRest: false,
  };
}

export function extractReturnTypeText(
  node: { returnType?: t.Node | null },
  source: string
): string | null {
  if (!node.returnType) return null;
  return extractTypeAnnotationText(node.returnType, source);
}

export function extractLeadingDocblock(node: t.Node): string | null {
  const comments = node.leadingComments;
  if (!comments || comments.length === 0) return null;

  for (let i = comments.length - 1; i >= 0; i--) {
    const comment = comments[i];
    if (comment.type === "CommentBlock" && comment.value.startsWith("*")) {
      const cleaned = comment.value
        .slice(1)
        .split(/\r?\n/)
        .map((line) => line.replace(/^\s*\*\s?/, "").trimEnd())
        .join("\n")
        .trim();
      return cleaned || null;
    }
  }
  return null;
}

export function getNodeLocation(node: t.Node): {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
} {
  return {
    startLine: node.loc?.start.line ?? 1,
    startColumn: typeof node.loc?.start.column === "number" ? node.loc.start.column + 1 : 1,
    endLine: node.loc?.end.line ?? node.loc?.start.line ?? 1,
    endColumn: typeof node.loc?.end.column === "number" ? node.loc.end.column + 1 : 1,
  };
}

export function getPropertyKeyName(key: t.Node, computed: boolean): string | null {
  if (t.isIdentifier(key) && !computed) return key.name;
  if (t.isPrivateName(key)) return `#${key.id.name}`;
  if (t.isStringLiteral(key)) return key.value;
  if (t.isNumericLiteral(key)) return String(key.value);
  return null;
}

/**
 * Estimates cyclomatic complexity of a function body iteratively without
 * descending into nested function declarations/expressions.
 */
export function computeComplexityScore(bodyNode: t.Node | null | undefined): number {
  if (!bodyNode) return 1;
  let score = 1;
  const stack: unknown[] = [bodyNode];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== "object") continue;

    if (Array.isArray(current)) {
      for (const item of current) stack.push(item);
      continue;
    }

    const node = current as t.Node;
    // Do not count branches belonging to nested functions/methods.
    if (
      node !== bodyNode &&
      (t.isFunctionDeclaration(node) ||
        t.isFunctionExpression(node) ||
        t.isArrowFunctionExpression(node) ||
        t.isClassMethod(node) ||
        t.isClassPrivateMethod(node) ||
        t.isObjectMethod(node))
    ) {
      continue;
    }

    if (
      t.isIfStatement(node) ||
      t.isForStatement(node) ||
      t.isForInStatement(node) ||
      t.isForOfStatement(node) ||
      t.isWhileStatement(node) ||
      t.isDoWhileStatement(node) ||
      t.isCatchClause(node) ||
      t.isConditionalExpression(node) ||
      (t.isSwitchCase(node) && node.test !== null)
    ) {
      score++;
    } else if (
      t.isLogicalExpression(node) &&
      (node.operator === "&&" || node.operator === "||" || node.operator === "??")
    ) {
      score++;
    }

    const record = node as unknown as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      if (
        key === "loc" ||
        key === "start" ||
        key === "end" ||
        key === "leadingComments" ||
        key === "trailingComments" ||
        key === "innerComments"
      ) {
        continue;
      }
      const value = record[key];
      if (value && typeof value === "object") stack.push(value);
    }
  }

  return score;
}
