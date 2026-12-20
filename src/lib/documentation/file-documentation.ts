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
import {
  buildMarkdownTable,
  formatCodeSpan,
  slugify,
} from "@/lib/documentation/utils/markdown";

export const fileDocumentationGenerator: DocSectionGenerator = {
  id: "files",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const docs: GeneratedDocDraft[] = [];

    for (const file of input.sourceFiles) {
      const components = input.analysis.components.filter((c) => c.sourceFileId === file.id);
      const deps = input.analysis.dependencies.filter((d) => d.sourceFileId === file.id);
      const endpoints = input.analysis.apiEndpoints.filter((e) => e.sourceFileId === file.id);
      const inbound = input.analysis.dependencies.filter(
        (d) => d.targetFileId === file.id && d.sourceFileId !== file.id
      );

      const exported = components.filter((c) => c.isExported);
      const functions = components.filter((c) =>
        ["function", "arrow_function", "function_expression"].includes(c.componentType)
      );
      const classes = components.filter((c) => c.componentType === "class");
      const interfaces = components.filter((c) => c.componentType === "interface");

      // Honest static purpose summary derived purely from extracted elements
      const parts: string[] = [];
      if (endpoints.length > 0) parts.push(`exposes ${endpoints.length} HTTP endpoint(s)`);
      if (classes.length > 0) parts.push(`defines ${classes.length} class(es)`);
      if (interfaces.length > 0) parts.push(`defines ${interfaces.length} interface(s)`);
      if (functions.length > 0) parts.push(`declares ${functions.length} function(s)`);
      const purpose =
        parts.length > 0
          ? `Static structure shows this ${file.language} file ${parts.join(", ")}.`
          : file.parseStatus === "unsupported"
            ? `Language (${file.language}) is currently unsupported for AST parsing.`
            : file.parseStatus === "error"
              ? "This file failed AST parsing; see parser warning below."
              : "No functions, classes, interfaces, or API endpoints were extracted from this file.";

      const md: string[] = [
        formatDocHeader({
          title: file.filename,
          subtitle: `${formatCodeSpan(file.relativePath)} • ${file.language} • ${file.lineCount} line(s) • ${file.sizeBytes} bytes`,
          sessionPublicId: input.analysis.session.publicId,
          generatedAt,
        }),
        "",
        "## Inferred Structural Role",
        purpose,
      ];

      if (file.parseError) {
        md.push("", "## Parser Warning", `> **Warning:** ${file.parseError}`);
      }

      md.push(
        "",
        "## Exported Symbols",
        exported.length > 0
          ? buildMarkdownTable(
              ["Symbol", "Type", "Location"],
              exported.map((c) => [
                formatCodeSpan(c.name),
                c.componentType,
                formatSourceLocation(file.relativePath, c.startLine, c.endLine),
              ])
            )
          : formatEmptySection("No exported symbols detected.")
      );

      if (classes.length > 0) {
        md.push(
          "",
          "## Classes",
          buildMarkdownTable(
            ["Class", "Extends", "Implements", "Lines"],
            classes.map((c) => [
              formatCodeSpan(c.name),
              c.extendsName ?? "—",
              c.implementsNames.length > 0 ? c.implementsNames.join(", ") : "—",
              `${c.startLine}-${c.endLine}`,
            ])
          )
        );
      }

      if (functions.length > 0) {
        md.push(
          "",
          "## Functions",
          buildMarkdownTable(
            ["Function", "Signature", "Async", "Lines"],
            functions.map((f) => [
              formatCodeSpan(f.name),
              f.signature ? formatCodeSpan(f.signature) : "—",
              f.isAsync ? "Yes" : "No",
              `${f.startLine}-${f.endLine}`,
            ])
          )
        );
      }

      if (interfaces.length > 0) {
        md.push(
          "",
          "## Interfaces",
          buildMarkdownTable(
            ["Interface", "Extends", "Lines"],
            interfaces.map((i) => [
              formatCodeSpan(i.name),
              i.extendsName ?? "—",
              `${i.startLine}-${i.endLine}`,
            ])
          )
        );
      }

      md.push(
        "",
        "## Imports & Dependencies",
        deps.length > 0
          ? buildMarkdownTable(
              ["Specifier", "Type", "Symbols", "Line"],
              deps.map((d) => [
                formatCodeSpan(d.sourceSpecifier),
                d.resolvedType,
                d.importedSymbols.map((s) => s.local).join(", ") || "—",
                String(d.lineNumber),
              ])
            )
          : formatEmptySection("No imports or requires detected.")
      );

      md.push(
        "",
        "## Related Internal Files (Inbound References)",
        inbound.length > 0
          ? Array.from(new Set(inbound.map((d) => d.sourceFilePath)))
              .map((p) => `- ${formatCodeSpan(p)}`)
              .join("\n")
          : formatEmptySection("No other uploaded files resolved imports pointing to this file.")
      );

      docs.push({
        scopeType: "file",
        sourceFileId: file.id,
        componentId: null,
        title: file.relativePath,
        slug: `file-${slugify(file.relativePath)}`,
        markdownContent: md.join("\n"),
        metadata: {
          relativePath: file.relativePath,
          language: file.language,
          parseStatus: file.parseStatus,
          symbolCount: components.length,
        },
      });
    }

    return docs;
  },
};
