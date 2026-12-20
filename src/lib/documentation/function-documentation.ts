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
  formatCodeBlock,
  formatCodeSpan,
} from "@/lib/documentation/utils/markdown";

export const functionDocumentationGenerator: DocSectionGenerator = {
  id: "functions",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const fns = input.analysis.components.filter((c) =>
      ["function", "arrow_function", "function_expression", "method", "constructor"].includes(
        c.componentType
      )
    );

    const md: string[] = [
      formatDocHeader({
        title: `${input.project.name} — Functions & Methods Reference`,
        subtitle: `Documents ${fns.length} function(s), method(s), and constructor(s) extracted via static AST analysis.`,
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
    ];

    if (fns.length === 0) {
      md.push("", formatEmptySection("No functions or methods were extracted in this analysis session."));
    } else {
      for (const fn of fns) {
        const outgoingCalls = input.analysis.relationships.filter(
          (r) =>
            r.relationshipType === "CALLS" &&
            (r.sourceComponentId === fn.id ||
              (r.sourceComponentId === null && r.sourceName === fn.name))
        );

        const flags = [
          fn.isExported ? "Exported" : "Internal",
          fn.isAsync ? "Async" : null,
          fn.isGenerator ? "Generator" : null,
          fn.isStatic ? "Static" : null,
        ].filter(Boolean);

        md.push(
          "",
          `## ${fn.name}${fn.nestingPath.length > 0 ? ` (${fn.nestingPath.join(".")})` : ""}`,
          "",
          fn.signature ? formatCodeBlock(fn.signature, "ts") : "",
          "",
          fn.docblock
            ? `**JSDoc:** ${fn.docblock}`
            : "_No JSDoc comment present. Behavior summary cannot be determined beyond static signature._",
          "",
          `- **Kind:** ${fn.componentType}`,
          `- **Visibility:** ${fn.visibility}`,
          `- **Flags:** ${flags.join(", ")}`,
          `- **Return Type:** ${fn.returnType ? formatCodeSpan(fn.returnType) : "Not annotated"}`,
          `- **Complexity Score (estimated):** ${fn.complexityScore}`,
          `- **Source Location:** ${formatSourceLocation(fn.filePath, fn.startLine, fn.endLine)}`
        );

        if (fn.parameters.length > 0) {
          md.push(
            "",
            "### Parameters",
            buildMarkdownTable(
              ["Parameter", "Type", "Optional", "Default"],
              fn.parameters.map((p) => [
                formatCodeSpan(p.name),
                p.type ? formatCodeSpan(p.type) : "Unannotated",
                p.isOptional ? "Yes" : "No",
                p.defaultValue ? formatCodeSpan(p.defaultValue) : "—",
              ])
            )
          );
        }

        if (outgoingCalls.length > 0) {
          md.push(
            "",
            "### Outgoing Calls (Static)",
            outgoingCalls
              .slice(0, 20)
              .map(
                (r) =>
                  `- ${formatCodeSpan(r.targetName)} (${r.isResolved ? "resolved" : "unresolved"})`
              )
              .join("\n")
          );
        }
      }
    }

    return [
      {
        scopeType: "function",
        sourceFileId: null,
        componentId: null,
        title: "Functions & Methods Reference",
        slug: "functions-and-methods-reference",
        markdownContent: md.filter((l) => l !== undefined).join("\n"),
        metadata: { count: fns.length },
      },
    ];
  },
};
