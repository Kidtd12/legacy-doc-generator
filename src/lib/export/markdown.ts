import {
  deduplicateArchivePath,
  sanitizeArchivePath,
  sanitizeFilenameSegment,
} from "@/lib/security/sanitize";
import { EXPORT_LIMITS } from "@/types/export";
import type { StoredGeneratedDiagram, StoredGeneratedDoc } from "@/types/documentation";
import {
  DIAGRAM_FILENAMES,
  SECTION_ORDER,
  SECTION_TITLES,
  filterDocsBySections,
  groupDocsBySection,
  type ExportFileEntry,
  type ExportSourceInput,
  type GeneratedExportArtifact,
} from "@/lib/export/types";

export interface MarkdownBundleResult {
  rootFolder: string;
  entries: ExportFileEntry[];
  warnings: string[];
  metadataJson: Record<string, unknown>;
}

function folderForDoc(doc: StoredGeneratedDoc): string {
  switch (doc.scopeType) {
    case "project_overview":
      return "overview/project-overview.md";
    case "architecture":
      return "overview/architecture.md";
    case "structure_summary":
      return "overview/structure-summary.md";
    case "file":
      return `files/${sanitizeFilenameSegment(doc.slug || doc.title, "file")}.md`;
    case "function":
      return `functions/${sanitizeFilenameSegment(doc.slug || doc.title, "function")}.md`;
    case "class":
      return `classes/${sanitizeFilenameSegment(doc.slug || doc.title, "class")}.md`;
    case "interface":
      return `classes/${sanitizeFilenameSegment(doc.slug || doc.title, "interface")}.md`;
    case "api_reference":
      return `apis/${sanitizeFilenameSegment(doc.slug || doc.title, "api-reference")}.md`;
    case "dependency_report":
      return `dependencies/${sanitizeFilenameSegment(doc.slug || doc.title, "dependencies")}.md`;
    case "relationships":
      return `relationships/${sanitizeFilenameSegment(doc.slug || doc.title, "relationships")}.md`;
    default:
      return `misc/${sanitizeFilenameSegment(doc.slug || doc.title, "doc")}.md`;
  }
}

function pathForDiagram(diagram: StoredGeneratedDiagram): string {
  if (diagram.diagramType === "flowchart") {
    return `diagrams/flowcharts/${sanitizeFilenameSegment(diagram.title, "flowchart")}.mmd`;
  }
  const baseName = DIAGRAM_FILENAMES[diagram.diagramType];
  if (baseName) return `diagrams/${baseName}`;
  return `diagrams/${sanitizeFilenameSegment(diagram.title, "diagram")}.mmd`;
}

function buildMetadataObject(
  input: ExportSourceInput,
  includedDocs: StoredGeneratedDoc[],
  includedDiagrams: StoredGeneratedDiagram[],
  filePaths: string[],
  warnings: string[]
): Record<string, unknown> {
  return {
    generator: "Automated Legacy Code Documentation Generator (LegacyDoc)",
    exportedAt: input.exportedAtIso,
    project: {
      publicId: input.project.publicId,
      name: input.project.name,
      description: input.project.description,
      primaryLanguage: input.project.primaryLanguage,
      projectType: input.project.projectType,
      techStack: input.project.techStack,
      versionLabel: input.project.versionLabel,
    },
    documentationRun: {
      publicId: input.run.publicId,
      analysisSessionPublicId: input.run.analysisSessionPublicId,
      status: input.run.status,
      createdAt: input.run.createdAt,
      completedAt: input.run.completedAt,
      sourceDocCount: input.run.docCount,
      sourceDiagramCount: input.run.diagramCount,
    },
    exportSelection: {
      sections: input.selectedSections,
      includeDiagrams: input.includeDiagrams,
      exportedDocCount: includedDocs.length,
      exportedDiagramCount: includedDiagrams.length,
    },
    files: filePaths,
    warnings,
    securityNotice:
      "Environment files (.env*), credentials, private keys, and session tokens are never included in exports.",
  };
}

function buildReadme(
  input: ExportSourceInput,
  grouped: Map<string, StoredGeneratedDoc[]>,
  docPathMap: Map<number, string>,
  diagramEntries: Array<{ diagram: StoredGeneratedDiagram; path: string }>,
  hasPdf: boolean
): string {
  const lines: string[] = [
    `# ${input.project.name} — Technical Documentation`,
    "",
    input.project.description ? `${input.project.description}\n` : "",
    "> Automatically generated from static AST analysis using **LegacyDoc** (Automated Legacy Code Documentation Generator).",
    "",
    "## Export Metadata",
    "",
    "| Field | Value |",
    "| :--- | :--- |",
    `| Project | ${input.project.name} |`,
    `| Primary Language | \`${input.project.primaryLanguage}\` |`,
    `| Project Type | \`${input.project.projectType}\` |`,
    ...(input.project.versionLabel ? [`| Version | \`${input.project.versionLabel}\` |`] : []),
    ...(input.project.techStack ? [`| Tech Stack | ${input.project.techStack} |`] : []),
    `| Documentation Run | \`${input.run.publicId}\` |`,
    `| Analysis Session | \`${input.run.analysisSessionPublicId}\` |`,
    `| Exported At | ${input.exportedAtIso} |`,
    `| Run Status | \`${input.run.status.toUpperCase()}\` |`,
    "",
    "## Contents",
    "",
    "- [Full Documentation Index](./index.md)",
    ...(hasPdf ? ["- [Formatted PDF Documentation](./project-documentation.pdf)"] : []),
    "- [Export Metadata (JSON)](./metadata.json)",
    "",
  ];

  for (const section of SECTION_ORDER) {
    const docs = grouped.get(section) ?? [];
    if (docs.length === 0) continue;
    lines.push(`### ${SECTION_TITLES[section]} (${docs.length})`);
    lines.push("");
    for (const doc of docs.slice(0, 100)) {
      const relPath = docPathMap.get(doc.id);
      if (relPath) {
        lines.push(`- [${doc.title}](./${relPath})`);
      }
    }
    if (docs.length > 100) {
      lines.push(`- _...and ${docs.length - 100} more document(s). See \`index.md\`._`);
    }
    lines.push("");
  }

  if (diagramEntries.length > 0) {
    lines.push(`### Mermaid Diagrams (${diagramEntries.length})`);
    lines.push("");
    for (const { diagram, path } of diagramEntries) {
      lines.push(`- [${diagram.title}](./${path}) (\`${diagram.diagramType}\`)`);
    }
    lines.push("");
  }

  lines.push("---", "", "_Note: All descriptions are derived strictly from static AST analysis. Runtime-only behaviors and unresolved dynamic references are marked explicitly where applicable._");
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

function buildIndexMarkdown(
  input: ExportSourceInput,
  grouped: Map<string, StoredGeneratedDoc[]>,
  docPathMap: Map<number, string>,
  diagramEntries: Array<{ diagram: StoredGeneratedDiagram; path: string }>
): string {
  const lines: string[] = [
    `# Documentation Index — ${input.project.name}`,
    "",
    `Generated from documentation run \`${input.run.publicId}\` on ${input.exportedAtIso}.`,
    "",
    "## Sections",
    "",
  ];

  for (const section of SECTION_ORDER) {
    const docs = grouped.get(section) ?? [];
    if (docs.length === 0) continue;
    lines.push(`### ${SECTION_TITLES[section]}`);
    lines.push("");
    lines.push("| Title | Scope | Path |");
    lines.push("| :--- | :--- | :--- |");
    for (const doc of docs) {
      const relPath = docPathMap.get(doc.id) ?? "";
      const safeTitle = doc.title.replaceAll("|", "\\|");
      lines.push(`| ${safeTitle} | \`${doc.scopeType}\` | [${relPath}](./${relPath}) |`);
    }
    lines.push("");
  }

  if (diagramEntries.length > 0) {
    lines.push("### Diagrams (Mermaid Source)");
    lines.push("");
    lines.push("| Title | Type | File |");
    lines.push("| :--- | :--- | :--- |");
    for (const { diagram, path } of diagramEntries) {
      const safeTitle = diagram.title.replaceAll("|", "\\|");
      lines.push(`| ${safeTitle} | \`${diagram.diagramType}\` | [${path}](./${path}) |`);
    }
    lines.push("");
  }

  return lines.join("\n").trim() + "\n";
}

/**
 * Generates the organized folder-tree representation of Markdown documentation,
 * Mermaid diagram source files, README.md, index.md, and metadata.json.
 * Reused directly by the ZIP packager (Milestone 6.3).
 */
export function buildMarkdownFolderBundle(
  input: ExportSourceInput,
  options: { includePdfLinkInReadme?: boolean } = {}
): MarkdownBundleResult {
  const warnings: string[] = [];
  const usedPaths = new Set<string>(["readme.md", "index.md", "metadata.json"]);
  if (options.includePdfLinkInReadme) {
    usedPaths.add("project-documentation.pdf");
  }

  const rootFolder = `${sanitizeFilenameSegment(input.project.name, "project")}-documentation`;
  const includedDocs = filterDocsBySections(input.docs, input.selectedSections);
  const includedDiagrams = input.includeDiagrams
    ? input.diagrams.slice(0, EXPORT_LIMITS.maxDiagramCount)
    : [];

  if (input.includeDiagrams && input.diagrams.length > EXPORT_LIMITS.maxDiagramCount) {
    warnings.push(
      `Exported first ${EXPORT_LIMITS.maxDiagramCount} of ${input.diagrams.length} diagrams due to safety limits.`
    );
  }

  if (includedDocs.length === 0 && includedDiagrams.length === 0) {
    warnings.push("No documents or diagrams matched the selected export sections.");
  }

  const grouped = groupDocsBySection(includedDocs);
  const docPathMap = new Map<number, string>();
  const entries: ExportFileEntry[] = [];

  for (const doc of includedDocs) {
    const rawRelPath = folderForDoc(doc);
    const safeRelPath = sanitizeArchivePath(rawRelPath);
    if (!safeRelPath) {
      warnings.push(`Skipped unsafe document path for "${doc.title}".`);
      continue;
    }
    const uniquePath = deduplicateArchivePath(safeRelPath, usedPaths);
    docPathMap.set(doc.id, uniquePath);

    const header = [
      `<!-- Generated by LegacyDoc | Run: ${input.run.publicId} | Scope: ${doc.scopeType} | Exported: ${input.exportedAtIso} -->`,
      "",
      doc.markdownContent.trim(),
      "",
    ].join("\n");

    entries.push({ path: uniquePath, content: header });
  }

  const diagramEntries: Array<{ diagram: StoredGeneratedDiagram; path: string }> = [];
  for (const diagram of includedDiagrams) {
    const rawRelPath = pathForDiagram(diagram);
    const safeRelPath = sanitizeArchivePath(rawRelPath);
    if (!safeRelPath) {
      warnings.push(`Skipped unsafe diagram path for "${diagram.title}".`);
      continue;
    }
    const uniquePath = deduplicateArchivePath(safeRelPath, usedPaths);
    diagramEntries.push({ diagram, path: uniquePath });
    entries.push({
      path: uniquePath,
      content: `${diagram.mermaidCode.trim()}\n`,
    });

    // Companion markdown wrapper for convenient viewing in GitHub/VS Code
    const mdWrapperPath = sanitizeArchivePath(uniquePath.replace(/\.mmd$/i, ".md"));
    if (mdWrapperPath) {
      const uniqueMdPath = deduplicateArchivePath(mdWrapperPath, usedPaths);
      const mdLines = [
        `# ${diagram.title}`,
        "",
        ...(diagram.description ? [diagram.description, ""] : []),
        `**Type:** \`${diagram.diagramType}\``,
        "",
        "```mermaid",
        diagram.mermaidCode.trim(),
        "```",
        "",
      ];
      entries.push({ path: uniqueMdPath, content: mdLines.join("\n") });
    }
  }

  const allPaths = ["README.md", "index.md", ...entries.map((e) => e.path), "metadata.json"];
  const metadataJson = buildMetadataObject(
    input,
    includedDocs,
    includedDiagrams,
    allPaths,
    warnings
  );

  entries.unshift(
    {
      path: "README.md",
      content: buildReadme(
        input,
        grouped,
        docPathMap,
        diagramEntries,
        Boolean(options.includePdfLinkInReadme)
      ),
    },
    {
      path: "index.md",
      content: buildIndexMarkdown(input, grouped, docPathMap, diagramEntries),
    }
  );
  entries.push({
    path: "metadata.json",
    content: JSON.stringify(metadataJson, null, 2) + "\n",
  });

  return { rootFolder, entries, warnings, metadataJson };
}

/**
 * Generates a single consolidated, downloadable Markdown document (.md) containing
 * all selected sections, table of contents, metadata header, and Mermaid diagram blocks.
 */
export function generateConsolidatedMarkdownExport(
  input: ExportSourceInput
): GeneratedExportArtifact {
  const warnings: string[] = [];
  const includedDocs = filterDocsBySections(input.docs, input.selectedSections);
  const includedDiagrams = input.includeDiagrams
    ? input.diagrams.slice(0, EXPORT_LIMITS.maxDiagramCount)
    : [];

  if (input.includeDiagrams && input.diagrams.length > EXPORT_LIMITS.maxDiagramCount) {
    warnings.push(
      `Included first ${EXPORT_LIMITS.maxDiagramCount} of ${input.diagrams.length} diagrams due to safety limits.`
    );
  }
  if (includedDocs.length === 0 && includedDiagrams.length === 0) {
    warnings.push("No documents or diagrams matched the selected export sections.");
  }

  const grouped = groupDocsBySection(includedDocs);
  const lines: string[] = [
    `# ${input.project.name} — Technical Documentation`,
    "",
    ...(input.project.description ? [input.project.description, ""] : []),
    "| Metadata | Value |",
    "| :--- | :--- |",
    `| Project | ${input.project.name} |`,
    `| Language | \`${input.project.primaryLanguage}\` |`,
    `| Type | \`${input.project.projectType}\` |`,
    ...(input.project.versionLabel ? [`| Version | \`${input.project.versionLabel}\` |`] : []),
    ...(input.project.techStack ? [`| Tech Stack | ${input.project.techStack} |`] : []),
    `| Documentation Run | \`${input.run.publicId}\` |`,
    `| Analysis Session | \`${input.run.analysisSessionPublicId}\` |`,
    `| Generated At | ${input.run.completedAt ?? input.run.createdAt} |`,
    `| Exported At | ${input.exportedAtIso} |`,
    `| Documents Included | ${includedDocs.length} |`,
    `| Diagrams Included | ${includedDiagrams.length} |`,
    "",
    "## Table of Contents",
    "",
  ];

  for (const section of SECTION_ORDER) {
    const docs = grouped.get(section) ?? [];
    if (docs.length === 0) continue;
    const anchor = SECTION_TITLES[section].toLowerCase().replace(/[^a-z0-9]+/g, "-");
    lines.push(`- [${SECTION_TITLES[section]}](#${anchor}) (${docs.length})`);
  }
  if (includedDiagrams.length > 0) {
    lines.push(`- [Mermaid Diagrams](#mermaid-diagrams) (${includedDiagrams.length})`);
  }
  lines.push("");

  for (const section of SECTION_ORDER) {
    const docs = grouped.get(section) ?? [];
    if (docs.length === 0) continue;
    lines.push("---", "", `## ${SECTION_TITLES[section]}`, "");
    for (const doc of docs) {
      lines.push(doc.markdownContent.trim(), "", "");
    }
  }

  if (includedDiagrams.length > 0) {
    lines.push("---", "", "## Mermaid Diagrams", "");
    for (const diag of includedDiagrams) {
      lines.push(`### ${diag.title}`, "");
      lines.push(`_Diagram Type: \`${diag.diagramType}\`_`, "");
      if (diag.description) {
        lines.push(diag.description, "");
      }
      lines.push("```mermaid", diag.mermaidCode.trim(), "```", "");
    }
  }

  const buffer = Buffer.from(lines.join("\n").replace(/\n{4,}/g, "\n\n\n").trim() + "\n", "utf8");
  const baseName = sanitizeFilenameSegment(input.project.name, "project");
  const dateStamp = input.exportedAtIso.slice(0, 10);

  return {
    filename: `${baseName}-documentation-${dateStamp}.md`,
    mimeType: "text/markdown; charset=utf-8",
    buffer,
    warnings,
  };
}
