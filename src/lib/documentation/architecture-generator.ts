import {
  formatDocHeader,
  formatEmptySection,
  formatFactNotice,
} from "@/lib/documentation/templates/sections";
import type {
  DocSectionGenerator,
  DocumentationGenerationInput,
  GeneratedDocDraft,
} from "@/lib/documentation/types";
import { buildMarkdownTable, formatCodeSpan } from "@/lib/documentation/utils/markdown";

export type ArchLayerName =
  | "API / Route Handlers"
  | "UI / Components"
  | "Services / Business Logic"
  | "Data / Repositories"
  | "Types & Models"
  | "Utilities / Helpers"
  | "Configuration & Docs"
  | "Other Modules";

export function classifyFileLayer(
  filePath: string,
  hasEndpoints: boolean
): ArchLayerName {
  const lower = filePath.replaceAll("\\", "/").toLowerCase();
  if (hasEndpoints || /(?:^|\/)(?:api|routes|controllers)\//.test(lower) || /\/route\.[cm]?[jt]sx?$/.test(lower)) {
    return "API / Route Handlers";
  }
  if (/(?:^|\/)(?:components|pages|views|ui)\//.test(lower) || /\.(?:jsx|tsx)$/.test(lower)) {
    return "UI / Components";
  }
  if (/(?:^|\/)(?:services|domain|usecases|handlers)\//.test(lower)) {
    return "Services / Business Logic";
  }
  if (/(?:^|\/)(?:db|database|repositories|repos|models|dao)\//.test(lower)) {
    return "Data / Repositories";
  }
  if (/(?:^|\/)(?:types|interfaces|schemas|dto)\//.test(lower)) {
    return "Types & Models";
  }
  if (/(?:^|\/)(?:utils|helpers|lib|common|shared)\//.test(lower)) {
    return "Utilities / Helpers";
  }
  if (/\.(?:json|md|yml|yaml|sql|env\.example)$/.test(lower)) {
    return "Configuration & Docs";
  }
  return "Other Modules";
}

export const architectureGenerator: DocSectionGenerator = {
  id: "architecture",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const endpointFiles = new Set(input.analysis.apiEndpoints.map((ep) => ep.filePath));

    const layerMap = new Map<ArchLayerName, string[]>();
    const fileToLayer = new Map<string, ArchLayerName>();

    for (const file of input.sourceFiles) {
      const layer = classifyFileLayer(file.relativePath, endpointFiles.has(file.relativePath));
      fileToLayer.set(file.relativePath, layer);
      const list = layerMap.get(layer) ?? [];
      list.push(file.relativePath);
      layerMap.set(layer, list);
    }

    const layerRows = Array.from(layerMap.entries()).map(([layer, files]) => [
      layer,
      String(files.length),
      files.slice(0, 4).map((f) => `\`${f}\``).join(", ") +
        (files.length > 4 ? ` (+${files.length - 4} more)` : ""),
    ]);

    // Compute real cross-layer internal dependency counts
    const crossLayerEdges = new Map<string, number>();
    for (const dep of input.analysis.dependencies) {
      if (dep.resolvedType !== "internal" || !dep.targetFilePath) continue;
      const fromLayer = fileToLayer.get(dep.sourceFilePath) ?? "Other Modules";
      const toLayer = fileToLayer.get(dep.targetFilePath) ?? "Other Modules";
      if (fromLayer === toLayer) continue;
      const key = `${fromLayer} → ${toLayer}`;
      crossLayerEdges.set(key, (crossLayerEdges.get(key) ?? 0) + 1);
    }

    const couplingRows = Array.from(crossLayerEdges.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([edge, count]) => [edge, String(count)]);

    // Most imported internal modules (hub files)
    const inboundCounts = new Map<string, number>();
    for (const dep of input.analysis.dependencies) {
      if (dep.resolvedType === "internal" && dep.targetFilePath) {
        inboundCounts.set(dep.targetFilePath, (inboundCounts.get(dep.targetFilePath) ?? 0) + 1);
      }
    }
    const hubRows = Array.from(inboundCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([file, count]) => [formatCodeSpan(file), String(count)]);

    const md = [
      formatDocHeader({
        title: `${input.project.name} — Architecture Summary`,
        subtitle:
          "Structural layering derived strictly from folder conventions, API endpoint detection, and resolved import edges.",
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
      "",
      "## Detected Architectural Layers",
      layerRows.length > 0
        ? buildMarkdownTable(["Layer", "Files", "Sample Files"], layerRows)
        : formatEmptySection("No source files available to classify."),
      "",
      "## Cross-Layer Dependencies",
      couplingRows.length > 0
        ? buildMarkdownTable(["Dependency Flow", "Import Count"], couplingRows)
        : formatEmptySection("No cross-layer internal imports were resolved."),
      "",
      "## Core / Most-Referenced Internal Modules",
      hubRows.length > 0
        ? buildMarkdownTable(["Module", "Inbound Imports"], hubRows)
        : formatEmptySection("No internal module fan-in relationships were detected."),
      "",
      formatFactNotice(
        [
          `${layerMap.size} architectural layer(s) identified from file paths and route handlers.`,
          `${crossLayerEdges.size} unique cross-layer dependency direction(s) observed.`,
        ],
        [
          "Layer classification uses directory naming conventions and file extensions; custom naming schemes may land in 'Other Modules'.",
          "Runtime service boundaries (databases, queues, external HTTP APIs) are not inferred without explicit static evidence.",
        ]
      ),
    ].join("\n");

    return [
      {
        scopeType: "architecture",
        sourceFileId: null,
        componentId: null,
        title: "Architecture Summary",
        slug: "architecture-summary",
        markdownContent: md,
        metadata: {
          layerCount: layerMap.size,
          crossLayerEdgeCount: crossLayerEdges.size,
        },
      },
    ];
  },
};
