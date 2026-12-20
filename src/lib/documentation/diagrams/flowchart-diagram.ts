import { parse } from "@babel/parser";
import traverse from "@babel/traverse";
import * as t from "@babel/types";
import type {
  DiagramGenerator,
  DocumentationGenerationInput,
  GeneratedDiagramDraft,
} from "@/lib/documentation/types";
import {
  MERMAID_LIMITS,
  createMermaidIdFactory,
  escapeMermaidLabel,
} from "@/lib/documentation/utils/mermaid";

const traverseAst: typeof traverse =
  typeof traverse === "function"
    ? traverse
    : (traverse as unknown as { default: typeof traverse }).default;

const MAX_FLOWCHARTS_PER_RUN = 6;

function findFunctionBodyAtLine(
  source: string,
  filePath: string,
  startLine: number
): t.BlockStatement | t.Expression | null {
  let ast: t.File;
  try {
    ast = parse(source, {
      sourceType: "unambiguous",
      sourceFilename: filePath,
      errorRecovery: true,
      plugins: [
        "typescript",
        "jsx",
        ["decorators", { decoratorsBeforeExport: true }],
        "classProperties",
        "classPrivateProperties",
        "classPrivateMethods",
        "dynamicImport",
        "optionalChaining",
        "nullishCoalescingOperator",
      ],
    });
  } catch {
    return null;
  }

  let found: t.BlockStatement | t.Expression | null = null;
  traverseAst(ast, {
    "FunctionDeclaration|FunctionExpression|ArrowFunctionExpression|ClassMethod|ClassPrivateMethod"(
      path
    ) {
      if (found) return;
      const line = path.node.loc?.start.line;
      if (line === startLine) {
        const body = (path.node as t.FunctionDeclaration).body;
        if (body) found = body;
        path.stop();
      }
    },
  });

  return found;
}

function buildStaticCfgMermaid(
  fnName: string,
  body: t.BlockStatement | t.Expression
): string | null {
  const ids = createMermaidIdFactory("S");
  const lines: string[] = ["flowchart TD"];
  const startId = ids.getId("entry");
  const endId = ids.getId("exit");

  lines.push(`  ${startId}(["Start: ${escapeMermaidLabel(fnName)}"])`);
  let prevId = startId;
  let truncated = false;

  const statements: t.Statement[] = t.isBlockStatement(body)
    ? body.body
    : [t.returnStatement(body)];

  if (statements.length === 0) return null;

  const addNode = (label: string, shape: "rect" | "diamond" | "round" = "rect"): string | null => {
    if (ids.size() >= MERMAID_LIMITS.MAX_FLOWCHART_NODES) {
      truncated = true;
      return null;
    }
    const id = ids.getId(`step-${ids.size()}`);
    const safe = escapeMermaidLabel(label);
    if (shape === "diamond") lines.push(`  ${id}{"${safe}"}`);
    else if (shape === "round") lines.push(`  ${id}(["${safe}"])`);
    else lines.push(`  ${id}["${safe}"]`);
    return id;
  };

  for (const stmt of statements) {
    if (truncated) break;

    if (t.isIfStatement(stmt)) {
      const condId = addNode("if condition", "diamond");
      if (!condId) break;
      lines.push(`  ${prevId} --> ${condId}`);

      const thenNode = addNode("then branch", "rect");
      if (thenNode) lines.push(`  ${condId} -->|true| ${thenNode}`);
      if (stmt.alternate) {
        const elseNode = addNode("else branch", "rect");
        if (elseNode) {
          lines.push(`  ${condId} -->|false| ${elseNode}`);
          prevId = thenNode ?? condId;
          const mergeId = addNode("continue", "round");
          if (mergeId) {
            if (thenNode) lines.push(`  ${thenNode} --> ${mergeId}`);
            lines.push(`  ${elseNode} --> ${mergeId}`);
            prevId = mergeId;
          }
          continue;
        }
      }
      prevId = thenNode ?? condId;
    } else if (
      t.isForStatement(stmt) ||
      t.isForInStatement(stmt) ||
      t.isForOfStatement(stmt) ||
      t.isWhileStatement(stmt) ||
      t.isDoWhileStatement(stmt)
    ) {
      const loopId = addNode("loop condition", "diamond");
      if (!loopId) break;
      lines.push(`  ${prevId} --> ${loopId}`);
      const bodyId = addNode("loop body", "rect");
      if (bodyId) {
        lines.push(`  ${loopId} -->|iterate| ${bodyId}`);
        lines.push(`  ${bodyId} --> ${loopId}`);
      }
      prevId = loopId;
    } else if (t.isSwitchStatement(stmt)) {
      const swId = addNode(`switch (${stmt.cases.length} cases)`, "diamond");
      if (!swId) break;
      lines.push(`  ${prevId} --> ${swId}`);
      prevId = swId;
    } else if (t.isTryStatement(stmt)) {
      const tryId = addNode("try block", "rect");
      if (!tryId) break;
      lines.push(`  ${prevId} --> ${tryId}`);
      if (stmt.handler) {
        const catchId = addNode("catch error", "rect");
        if (catchId) lines.push(`  ${tryId} -.->|error| ${catchId}`);
      }
      prevId = tryId;
    } else if (t.isReturnStatement(stmt)) {
      const retId = addNode("return", "round");
      if (!retId) break;
      lines.push(`  ${prevId} --> ${retId}`);
      lines.push(`  ${retId} --> ${endId}`);
      prevId = retId;
      break;
    } else if (t.isThrowStatement(stmt)) {
      const throwId = addNode("throw error", "round");
      if (!throwId) break;
      lines.push(`  ${prevId} --> ${throwId}`);
      lines.push(`  ${throwId} --> ${endId}`);
      prevId = throwId;
      break;
    } else if (t.isVariableDeclaration(stmt)) {
      const names = stmt.declarations
        .map((d) => (t.isIdentifier(d.id) ? d.id.name : "pattern"))
        .slice(0, 3)
        .join(", ");
      const varId = addNode(`declare ${names}`, "rect");
      if (!varId) break;
      lines.push(`  ${prevId} --> ${varId}`);
      prevId = varId;
    } else if (t.isExpressionStatement(stmt) && t.isCallExpression(stmt.expression)) {
      const callee = t.isIdentifier(stmt.expression.callee)
        ? stmt.expression.callee.name
        : "call()";
      const callId = addNode(`call ${callee}`, "rect");
      if (!callId) break;
      lines.push(`  ${prevId} --> ${callId}`);
      prevId = callId;
    }
  }

  if (truncated) {
    const noteId = ids.getId("truncated");
    lines.push(`  ${noteId}["...further statements omitted (cap)"]`);
    lines.push(`  ${prevId} --> ${noteId}`);
    prevId = noteId;
  }

  lines.push(`  ${endId}(["End"])`);
  if (prevId !== endId && !lines.some((l) => l.includes(`${prevId} --> ${endId}`))) {
    lines.push(`  ${prevId} --> ${endId}`);
  }

  return lines.length > 4 ? lines.join("\n") : null;
}

export const flowchartDiagramGenerator: DiagramGenerator = {
  id: "function-flowcharts",
  diagramType: "flowchart",
  generate(input: DocumentationGenerationInput): GeneratedDiagramDraft[] {
    const contentByFileId = new Map<number, string>();
    for (const sf of input.sourceFiles) {
      if (sf.content) contentByFileId.set(sf.id, sf.content);
    }
    if (contentByFileId.size === 0) return [];

    // Prioritize higher-complexity named functions/methods with available source content
    const candidates = input.analysis.components
      .filter(
        (c) =>
          ["function", "arrow_function", "function_expression", "method"].includes(
            c.componentType
          ) &&
          c.name !== "<anonymous>" &&
          contentByFileId.has(c.sourceFileId)
      )
      .sort((a, b) => b.complexityScore - a.complexityScore)
      .slice(0, MAX_FLOWCHARTS_PER_RUN);

    const drafts: GeneratedDiagramDraft[] = [];
    for (const fn of candidates) {
      const src = contentByFileId.get(fn.sourceFileId);
      if (!src) continue;
      const body = findFunctionBodyAtLine(src, fn.filePath, fn.startLine);
      if (!body) continue;
      const mermaidCode = buildStaticCfgMermaid(fn.name, body);
      if (!mermaidCode) continue;

      drafts.push({
        diagramType: "flowchart",
        sourceFileId: fn.sourceFileId,
        componentId: fn.id,
        title: `Flowchart: ${fn.name}()`,
        mermaidCode,
        description: `Static structural control-flow chart for ${fn.filePath}:${fn.startLine}-${fn.endLine} (not a runtime execution trace).`,
      });
    }

    return drafts;
  },
};
