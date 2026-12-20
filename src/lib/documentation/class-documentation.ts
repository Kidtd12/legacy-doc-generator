import {
  formatDocHeader,
  formatEmptySection,
  formatSourceLocation,
} from "@/lib/documentation/templates/sections";
import type {
  DocSectionGenerator,
  DocumentationGenerationInput,
  GeneratedDocDraft,
} from "@/lib/documentation/types";
import { buildMarkdownTable, formatCodeSpan } from "@/lib/documentation/utils/markdown";

export const classDocumentationGenerator: DocSectionGenerator = {
  id: "classes",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const classes = input.analysis.components.filter((c) => c.componentType === "class");
    const interfaces = input.analysis.components.filter((c) => c.componentType === "interface");
    const enums = input.analysis.components.filter((c) => c.componentType === "enum");
    const typeAliases = input.analysis.components.filter((c) => c.componentType === "type_alias");
    const namespaces = input.analysis.components.filter((c) => c.componentType === "namespace");

    const md: string[] = [
      formatDocHeader({
        title: `${input.project.name} — Classes & Interfaces`,
        subtitle: `Documents ${classes.length} class(es), ${interfaces.length} interface(s), ${enums.length} enum(s), ${typeAliases.length} type alias(es), and ${namespaces.length} namespace(s).`,
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
    ];

    if (classes.length === 0) {
      md.push("", "## Classes", "", formatEmptySection("No classes detected in this analysis session."));
    } else {
      md.push("", "## Classes");
      for (const cls of classes) {
        const props = input.analysis.components.filter(
          (c) => c.parentComponentId === cls.id && c.componentType === "property"
        );
        const methods = input.analysis.components.filter(
          (c) =>
            c.parentComponentId === cls.id &&
            (c.componentType === "method" || c.componentType === "constructor")
        );

        md.push(
          "",
          `### ${cls.name}`,
          "",
          cls.docblock ?? "_No JSDoc description present._",
          "",
          `- **Location:** ${formatSourceLocation(cls.filePath, cls.startLine, cls.endLine)}`,
          `- **Exported:** ${cls.isExported ? "Yes" : "No"}`,
          `- **Abstract:** ${cls.isAbstract ? "Yes" : "No"}`,
          `- **Extends:** ${cls.extendsName ? formatCodeSpan(cls.extendsName) : "None"}`,
          `- **Implements:** ${cls.implementsNames.length > 0 ? cls.implementsNames.map(formatCodeSpan).join(", ") : "None"}`
        );

        if (props.length > 0) {
          md.push(
            "",
            "**Properties:**",
            "",
            buildMarkdownTable(
              ["Property", "Visibility", "Type", "Static", "Line"],
              props.map((p) => [
                formatCodeSpan(p.name),
                p.visibility,
                p.returnType ? formatCodeSpan(p.returnType) : "Unannotated",
                p.isStatic ? "Yes" : "No",
                String(p.startLine),
              ])
            )
          );
        }

        if (methods.length > 0) {
          md.push(
            "",
            "**Methods & Constructors:**",
            "",
            buildMarkdownTable(
              ["Method", "Visibility", "Signature", "Async", "Line"],
              methods.map((mt) => [
                formatCodeSpan(mt.name),
                mt.visibility,
                mt.signature ? formatCodeSpan(mt.signature) : "—",
                mt.isAsync ? "Yes" : "No",
                String(mt.startLine),
              ])
            )
          );
        }
      }
    }

    if (interfaces.length > 0) {
      md.push(
        "",
        "## Interfaces",
        "",
        buildMarkdownTable(
          ["Interface", "Extends", "Exported", "Location"],
          interfaces.map((i) => [
            formatCodeSpan(i.name),
            i.implementsNames.length > 0 ? i.implementsNames.join(", ") : i.extendsName ?? "—",
            i.isExported ? "Yes" : "No",
            formatSourceLocation(i.filePath, i.startLine, i.endLine),
          ])
        )
      );
    }

    if (enums.length > 0 || typeAliases.length > 0 || namespaces.length > 0) {
      md.push(
        "",
        "## Enums, Type Aliases & Namespaces",
        "",
        buildMarkdownTable(
          ["Name", "Kind", "Definition / Summary", "Location"],
          [...enums, ...typeAliases, ...namespaces].map((t) => [
            formatCodeSpan(t.name),
            t.componentType,
            t.signature ? formatCodeSpan(t.signature) : "—",
            formatSourceLocation(t.filePath, t.startLine, t.endLine),
          ])
        )
      );
    }

    return [
      {
        scopeType: "class",
        sourceFileId: null,
        componentId: null,
        title: "Classes & Interfaces",
        slug: "classes-and-interfaces",
        markdownContent: md.join("\n"),
        metadata: {
          classesCount: classes.length,
          interfacesCount: interfaces.length,
          enumsCount: enums.length,
          typeAliasesCount: typeAliases.length,
        },
      },
    ];
  },
};
