import { classifyFileLayer } from "@/lib/documentation/architecture-generator";
import type {
  DiagramGenerator,
  DocumentationGenerationInput,
  GeneratedDiagramDraft,
} from "@/lib/documentation/types";
import {
  createMermaidIdFactory,
  escapeMermaidLabel,
} from "@/lib/documentation/utils/mermaid";

export const architectureDiagramGenerator: DiagramGenerator = {
  id: "architecture-diagram",
  diagramType: "architecture",
  generate(input: DocumentationGenerationInput): GeneratedDiagramDraft[] {
    if (input.sourceFiles.length === 0) return [];

    const endpointFiles = new Set(input.analysis.apiEndpoints.map((ep) => ep.filePath));
    const fileToLayer = new Map<string, string>();
    const layerCounts = new Map<string, number>();

    for (const file of input.sourceFiles) {
      const layer = classifyFileLayer(file.relativePath, endpointFiles.has(file.relativePath));
      fileToLayer.set(file.relativePath, layer);
      layerCounts.set(layer, (layerCounts.get(layer) ?? 0) + 1);
    }

    const ids = createMermaidIdFactory("L");
    const lines: string[] = ["flowchart TB"];

    for (const [layer, count] of layerCounts.entries()) {
      const id = ids.getId(layer);
      lines.push(`  ${id}["${escapeMermaidLabel(`${layer} (${count} files)`)}"]`);
    }

    const hasExternal = input.analysis.dependencies.some((d) => d.resolvedType === "external");
    if (hasExternal) {
      const extId = ids.getId("External Packages");
      lines.push(`  ${extId}(["External Packages"])`);
    }

    const edgeCounts = new Map<string, number>();
    for (const dep of input.analysis.dependencies) {
      const fromLayer = fileToLayer.get(dep.sourceFilePath) ?? "Other Modules";
      if (dep.resolvedType === "internal" && dep.targetFilePath) {
        const toLayer = fileToLayer.get(dep.targetFilePath) ?? "Other Modules";
        if (fromLayer === toLayer) continue;
        const key = `${ids.getId(fromLayer)}|${ids.getId(toLayer)}`;
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      } else if (dep.resolvedType === "external" && hasExternal) {
        const key = `${ids.getId(fromLayer)}|${ids.getId("External Packages")}`;
        edgeCounts.set(key, (edgeCounts.get(key) ?? 0) + 1);
      }
    }

    for (const [key, count] of edgeCounts.entries()) {
      const [src, tgt] = key.split("|");
      lines.push(`  ${src} -->|${count} imports| ${tgt}`);
    }

    return [
      {
        diagramType: "architecture",
        sourceFileId: null,
        componentId: null,
        title: "High-Level Architecture Diagram",
        mermaidCode: lines.join("\n"),
        description: "Groups uploaded files into structural layers and displays real cross-layer import counts.",
      },
    ];
  },
};
