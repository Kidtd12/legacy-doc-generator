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

export const dependencyDiagramGenerator: DiagramGenerator = {
  id: "dependency-graph",
  diagramType: "dependency_graph",
  generate(input: DocumentationGenerationInput): GeneratedDiagramDraft[] {
    const usable = input.analysis.dependencies.filter(
      (d) => d.resolvedType !== "unresolved" || d.sourceSpecifier !== "<dynamic>"
    );

    if (usable.length === 0) {
      return [];
    }

    const ids = createMermaidIdFactory("D");
    const internalNodes = new Map<string, string>();
    const externalNodes = new Map<string, string>();
    const edgeSet = new Set<string>();
    const edgeLines: string[] = [];

    for (const dep of usable) {
      if (edgeLines.length >= MERMAID_LIMITS.MAX_DEPENDENCY_EDGES) break;
      if (ids.size() >= MERMAID_LIMITS.MAX_DEPENDENCY_NODES) break;

      const srcKey = `file:${dep.sourceFilePath}`;
      const srcId = ids.getId(srcKey);
      internalNodes.set(srcId, escapeMermaidLabel(dep.sourceFilePath));

      if (dep.resolvedType === "internal" && dep.targetFilePath) {
        const tgtKey = `file:${dep.targetFilePath}`;
        const tgtId = ids.getId(tgtKey);
        internalNodes.set(tgtId, escapeMermaidLabel(dep.targetFilePath));
        const edge = `  ${srcId} --> ${tgtId}`;
        if (!edgeSet.has(edge)) {
          edgeSet.add(edge);
          edgeLines.push(edge);
        }
      } else {
        const pkgKey = `pkg:${dep.sourceSpecifier}`;
        const tgtId = ids.getId(pkgKey);
        externalNodes.set(tgtId, escapeMermaidLabel(dep.sourceSpecifier));
        const arrow = dep.resolvedType === "unresolved" ? "-.->" : "-->";
        const edge = `  ${srcId} ${arrow} ${tgtId}`;
        if (!edgeSet.has(edge)) {
          edgeSet.add(edge);
          edgeLines.push(edge);
        }
      }
    }

    if (edgeLines.length === 0) return [];

    const lines: string[] = ["flowchart LR"];
    if (internalNodes.size > 0) {
      lines.push('  subgraph Internal["Internal Source Files"]');
      for (const [id, label] of internalNodes.entries()) {
        lines.push(`    ${id}["${label}"]`);
      }
      lines.push("  end");
    }
    if (externalNodes.size > 0) {
      lines.push('  subgraph Packages["External / Built-in / Unresolved"]');
      for (const [id, label] of externalNodes.entries()) {
        lines.push(`    ${id}(["${label}"])`);
      }
      lines.push("  end");
    }
    lines.push(...edgeLines);

    return [
      {
        diagramType: "dependency_graph",
        sourceFileId: null,
        componentId: null,
        title: "Module Dependency Graph",
        mermaidCode: lines.join("\n"),
        description: `Maps ${edgeLines.length} static dependency edge(s). Dashed arrows indicate unresolved specifiers.`,
      },
    ];
  },
};
