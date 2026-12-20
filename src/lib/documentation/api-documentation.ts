import {
  formatDocHeader,
  formatEmptySection,
  formatFactNotice,
  formatSourceLocation,
} from "@/lib/documentation/templates/sections";
import type {
  DocSectionGenerator,
  DocumentationGenerationInput,
  GeneratedDocDraft,
} from "@/lib/documentation/types";
import { buildMarkdownTable, formatCodeSpan } from "@/lib/documentation/utils/markdown";

const AUTH_KEYWORD_HINT = /(auth|session|jwt|token|guard|protect|verify|role|admin|permission)/i;

export const apiDocumentationGenerator: DocSectionGenerator = {
  id: "apiReference",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const generatedAt = new Date().toISOString();
    const endpoints = input.analysis.apiEndpoints;

    const md: string[] = [
      formatDocHeader({
        title: `${input.project.name} — API Reference`,
        subtitle: `Documents ${endpoints.length} HTTP endpoint(s) detected statically from supported route frameworks.`,
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
    ];

    if (endpoints.length === 0) {
      md.push(
        "",
        formatEmptySection(
          "No Next.js App Router route handlers or Express-style routes were detected in this analysis session."
        )
      );
    } else {
      md.push(
        "",
        "## Endpoint Summary",
        buildMarkdownTable(
          ["Method", "Route Path", "Framework", "Handler", "Source"],
          endpoints.map((ep) => [
            ep.httpMethod,
            `${ep.routePath}${ep.isDynamic ? " (dynamic)" : ""}`,
            ep.framework,
            ep.handlerName ?? "—",
            formatSourceLocation(ep.filePath, ep.startLine, ep.endLine),
          ])
        )
      );

      for (const ep of endpoints) {
        const authHints = ep.middlewares.filter((mw) => AUTH_KEYWORD_HINT.test(mw));

        md.push(
          "",
          `## \`${ep.httpMethod}\` ${ep.routePath}`,
          "",
          `- **Framework:** ${formatCodeSpan(ep.framework)}`,
          `- **Handler:** ${ep.handlerName ? formatCodeSpan(ep.handlerName) : "Not statically identifiable"}`,
          `- **Source:** ${formatSourceLocation(ep.filePath, ep.startLine, ep.endLine)}`,
          `- **Dynamic Route:** ${ep.isDynamic ? "Yes (contains path parameter or dynamic expression)" : "No"}`,
          `- **Middleware References:** ${ep.middlewares.length > 0 ? ep.middlewares.map(formatCodeSpan).join(", ") : "None detected"}`,
          `- **Auth / Authorization Evidence:** ${
            authHints.length > 0
              ? `Middleware identifier(s) ${authHints.map(formatCodeSpan).join(", ")} suggest possible auth logic (not verified at runtime).`
              : "No authentication middleware detected statically."
          }`,
          `- **Request Body Schema:** _Not statically determinable from route signature alone._`,
          `- **Response Body Schema:** _Not statically determinable from route signature alone._`
        );

        if (ep.parameters.length > 0) {
          md.push(
            "",
            "### Handler Parameters",
            buildMarkdownTable(
              ["Parameter", "Type", "Optional"],
              ep.parameters.map((p) => [
                formatCodeSpan(p.name),
                p.type ? formatCodeSpan(p.type) : "Unannotated",
                p.isOptional ? "Yes" : "No",
              ])
            )
          );
        }
      }

      md.push(
        "",
        formatFactNotice(
          [`${endpoints.length} HTTP endpoint(s) detected via Babel AST.`],
          [
            "Request body shapes, response JSON payloads, HTTP status codes, and runtime auth enforcement cannot be guaranteed from route headers alone.",
            "Routes mounted across files via Express app.use(prefix, router) are not yet prefix-composed.",
          ]
        )
      );
    }

    return [
      {
        scopeType: "api_reference",
        sourceFileId: null,
        componentId: null,
        title: "API Reference",
        slug: "api-reference",
        markdownContent: md.join("\n"),
        metadata: { count: endpoints.length },
      },
    ];
  },
};
