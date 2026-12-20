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

export const functionRelationshipDiagramGenerator: DiagramGenerator = {
  id: "function-relationships",
  diagramType: "function_relationship",
  generate(input: DocumentationGenerationInput): GeneratedDiagramDraft[] {
    const edges = input.analysis.relationships.filter(
      (r) =>
        (r.relationshipType === "CALLS" || r.relationshipType === "USES") &&
        r.sourceName !== "<anonymous>" &&
        r.targetName !== "<dynamic>"
    );

    if (edges.length === 0) {
      return [];
    }

    const ids = createMermaidIdFactory("F");
    const nodeDefs = new Map<string, string>();
    const edgeSet = new Set<string>();
    const edgeLines: string[] = [];

    for (const rel of edges) {
      if (edgeLines.length >= MERMAID_LIMITS.MAX_FUNCTION_REL_EDGES) break;
      if (ids.size() >= MERMAID_LIMITS.MAX_FUNCTION_REL_NODES) break;

      const srcId = ids.getId(rel.sourceName);
      const tgtId = ids.getId(rel.targetName);
      nodeDefs.set(srcId, escapeMermaidLabel(rel.sourceName));
      nodeDefs.set(tgtId, escapeMermaidLabel(rel.targetName));

      const arrow = rel.isResolved ? `-->|${rel.relationshipType}|` : `-.->|${rel.relationshipType}|`;
      const edge = `  ${srcId} ${arrow} ${tgtId}`;
      if (!edgeSet.has(edge)) {
        edgeSet.add(edge);
        edgeLines.push(edge);
      }
    }

    if (edgeLines.length === 0) return [];

    const lines: string[] = ["flowchart LR"];
    for (const [id, label] of nodeDefs.entries()) {
      lines.push(`  ${id}["${label}"]`);
    }
    lines.push(...edgeLines);

    return [
      {
        diagramType: "function_relationship",
        sourceFileId: null,
        componentId: null,
        title: "Function & Component Relationship Graph",
        mermaidCode: lines.join("\n"),
        description: `Shows ${edgeLines.length} static CALLS and USES relationship(s). Dashed arrows represent unresolved targets.`,
      },
    ];
  },
};
