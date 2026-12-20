import {
  formatDocHeader,
  formatEmptySection,
} from "@/lib/documentation/templates/sections";
import type {
  DocSectionGenerator,
  DocumentationGenerationInput,
  GeneratedDocDraft,
} from "@/lib/documentation/types";
import { buildMarkdownTable, formatCodeSpan } from "@/lib/documentation/utils/markdown";

export const dependencyDocumentationGenerator: DocSectionGenerator = {
  id: "dependencies",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const deps = input.analysis.dependencies;

    const groups = {
      internal: deps.filter((d) => d.resolvedType === "internal"),
      external: deps.filter((d) => d.resolvedType === "external"),
      builtin: deps.filter((d) => d.resolvedType === "builtin"),
      unresolved: deps.filter((d) => d.resolvedType === "unresolved"),
    };

    const md: string[] = [
      formatDocHeader({
        title: `${input.project.name} — Dependencies Report`,
        subtitle: `Classifies ${deps.length} static import, require, re-export, and dynamic import statement(s).`,
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
      "",
      buildMarkdownTable(
        ["Category", "Count"],
        [
          ["Internal (resolved)", String(groups.internal.length)],
          ["External (confirmed via package.json)", String(groups.external.length)],
          ["Built-in (Node.js stdlib)", String(groups.builtin.length)],
          ["Unresolved", String(groups.unresolved.length)],
        ]
      ),
    ];

    for (const [label, list] of [
      ["Internal Dependencies", groups.internal],
      ["External Package Dependencies", groups.external],
      ["Built-in / Standard Library Modules", groups.builtin],
      ["Unresolved Specifiers", groups.unresolved],
    ] as const) {
      md.push(
        "",
        `## ${label}`,
        list.length > 0
          ? buildMarkdownTable(
              ["Importing File", "Specifier", "Kind", "Symbols", "Line"],
              list.slice(0, 150).map((d) => [
                formatCodeSpan(d.sourceFilePath),
                formatCodeSpan(d.targetFilePath ?? d.sourceSpecifier),
                d.dependencyKind,
                d.importedSymbols.map((s) => s.local).join(", ") || "—",
                String(d.lineNumber),
              ])
            )
          : formatEmptySection(`No ${label.toLowerCase()} detected.`)
      );
    }

    return [
      {
        scopeType: "dependency_report",
        sourceFileId: null,
        componentId: null,
        title: "Dependencies Report",
        slug: "dependencies-report",
        markdownContent: md.join("\n"),
        metadata: {
          total: deps.length,
          internal: groups.internal.length,
          external: groups.external.length,
          builtin: groups.builtin.length,
          unresolved: groups.unresolved.length,
        },
      },
    ];
  },
};

export const relationshipsDocumentationGenerator: DocSectionGenerator = {
  id: "relationships",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const rels = input.analysis.relationships;

    const byType = new Map<string, typeof rels>();
    for (const rel of rels) {
      const list = byType.get(rel.relationshipType) ?? [];
      list.push(rel);
      byType.set(rel.relationshipType, list);
    }

    const md: string[] = [
      formatDocHeader({
        title: `${input.project.name} — Component Relationships`,
        subtitle: `Documents ${rels.length} statically extracted relationship(s) across CALLS, IMPORTS, EXTENDS, IMPLEMENTS, USES, and CONTAINS.`,
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
    ];

    if (rels.length === 0) {
      md.push("", formatEmptySection("No component relationships were extracted."));
    } else {
      md.push(
        "",
        buildMarkdownTable(
          ["Relationship Type", "Count"],
          Array.from(byType.entries()).map(([k, v]) => [k, String(v.length)])
        )
      );

      for (const [type, list] of byType.entries()) {
        md.push(
          "",
          `## ${type}`,
          buildMarkdownTable(
            ["Source", "Target", "Status", "Line"],
            list.slice(0, 120).map((r) => [
              formatCodeSpan(r.sourceName),
              formatCodeSpan(r.targetName),
              r.isResolved ? "resolved" : "unresolved",
              String(r.lineNumber),
            ])
          )
        );
      }
    }

    return [
      {
        scopeType: "relationships",
        sourceFileId: null,
        componentId: null,
        title: "Component Relationships",
        slug: "component-relationships",
        markdownContent: md.join("\n"),
        metadata: { total: rels.length },
      },
    ];
  },
};
