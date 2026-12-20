import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { runDocumentationGenerators } from "@/lib/documentation/generator";
import {
  formatDocHeader,
  formatFactNotice,
  formatSourceLocation,
} from "@/lib/documentation/templates/sections";
import type {
  DocSectionGenerator,
  DocumentationGenerationInput,
} from "@/lib/documentation/types";
import {
  buildMarkdownTable,
  escapeTableCell,
  extractHeadingsForToc,
  formatCodeBlock,
  formatCodeSpan,
  slugify,
} from "@/lib/documentation/utils/markdown";
import {
  createMermaidIdFactory,
  escapeMermaidLabel,
  sanitizeMermaidIdentifier,
} from "@/lib/documentation/utils/mermaid";

function createMinimalInput(): DocumentationGenerationInput {
  return {
    project: {
      id: 1,
      publicId: "11111111-1111-4111-8111-111111111111",
      name: "Sample Legacy App",
      description: null,
      primaryLanguage: "typescript",
      projectType: "api_service",
      techStack: null,
      versionLabel: null,
    },
    analysis: {
      session: {
        id: 10,
        publicId: "22222222-2222-4222-8222-222222222222",
        projectPublicId: "11111111-1111-4111-8111-111111111111",
        projectName: "Sample Legacy App",
        status: "partial",
        progressPercent: 100,
        totalFiles: 3,
        analyzedFiles: 2,
        failedFiles: 1,
        errorSummary: "1 failed",
        metrics: {
          totalFiles: 3,
          analyzedFiles: 2,
          partialFiles: 0,
          unsupportedFiles: 0,
          failedFiles: 1,
          functionsCount: 0,
          methodsCount: 0,
          classesCount: 0,
          interfacesCount: 0,
          propertiesCount: 0,
          enumsCount: 0,
          typeAliasesCount: 0,
          namespacesCount: 0,
          dependenciesCount: 0,
          apiEndpointsCount: 0,
          relationshipsCount: 0,
          errorsCount: 1,
        },
        startedAt: null,
        completedAt: null,
        createdAt: "2026-12-20T00:00:00.000Z",
      },
      components: [],
      dependencies: [],
      apiEndpoints: [],
      relationships: [],
      errors: [],
    },
    sourceFiles: [],
  };
}

describe("Milestone 5.1 — Documentation & Mermaid Utilities", () => {
  it("escapes Markdown table cells, builds GFM tables, and handles backticks safely", () => {
    assert.equal(escapeTableCell("a | b\nc"), "a \\| b c");
    assert.equal(escapeTableCell(null), "—");
    assert.equal(formatCodeSpan("a`b"), "``a`b``");
    assert.equal(formatCodeBlock("```js\nx\n```", "md").startsWith("````md\n"), true);

    const table = buildMarkdownTable(["Name", "Type"], [["foo | bar", "string"]]);
    assert.equal(table, "| Name | Type |\n| --- | --- |\n| foo \\| bar | string |");
    assert.equal(slugify("User Service / API!"), "user-service-api");
  });

  it("extracts Table of Contents headings while ignoring fenced code blocks", () => {
    const md = [
      "# Top Title",
      "## Overview",
      "```bash",
      "## Not A Heading",
      "```",
      "### Details",
    ].join("\n");

    const toc = extractHeadingsForToc(md);
    assert.equal(toc.length, 2);
    assert.equal(toc[0].text, "Overview");
    assert.equal(toc[1].level, 3);
  });

  it("generates deterministic safe Mermaid IDs and escapes special characters", () => {
    const ids = createMermaidIdFactory("C");
    assert.equal(ids.getId("UserService"), "C1");
    assert.equal(ids.getId("OrderService"), "C2");
    assert.equal(ids.getId("UserService"), "C1");
    assert.equal(ids.size(), 2);

    const escaped = escapeMermaidLabel('Promise<User> [a|b] "quoted" {x} #priv;');
    assert.equal(escaped.includes('"'), false);
    assert.equal(escaped.includes("<"), false);
    assert.equal(escaped.includes("["), false);
    assert.equal(escaped.includes("|"), false);

    assert.equal(sanitizeMermaidIdentifier("class"), "class_");
    assert.equal(sanitizeMermaidIdentifier("123bad"), "_123bad");
  });

  it("formats section templates with explicit static analysis basis", () => {
    const header = formatDocHeader({
      title: "Project Overview",
      sessionPublicId: "22222222-2222-4222-8222-222222222222",
      generatedAt: "2026-12-20T10:00:00Z",
    });
    assert.ok(header.includes("static AST analysis"));
    assert.equal(formatSourceLocation("src/a.ts", 10, 22), "`src/a.ts:10-22`");
    const notice = formatFactNotice(["1 class detected"], ["Runtime types unavailable"]);
    assert.ok(notice.includes("**Detected:** 1 class detected"));
    assert.ok(notice.includes("**Limitation:** Runtime types unavailable"));
  });
});

describe("Milestone 5.1 — Documentation Generator Scaffold", () => {
  it("isolates failing generators, deduplicates slugs, and records partial warnings", () => {
    const okGen: DocSectionGenerator = {
      id: "projectOverview",
      generate: () => [
        {
          scopeType: "project_overview",
          sourceFileId: null,
          componentId: null,
          title: "Overview",
          slug: "overview",
          markdownContent: "# Overview",
          metadata: {},
        },
        {
          scopeType: "project_overview",
          sourceFileId: null,
          componentId: null,
          title: "Overview Duplicate",
          slug: "overview",
          markdownContent: "# Overview 2",
          metadata: {},
        },
      ],
    };

    const failingGen: DocSectionGenerator = {
      id: "architecture",
      generate: () => {
        throw new Error("boom");
      },
    };

    const result = runDocumentationGenerators(
      createMinimalInput(),
      [okGen, failingGen],
      []
    );

    assert.equal(result.status, "partial");
    assert.equal(result.docs.length, 2);
    assert.equal(result.docs[0].slug, "overview");
    assert.equal(result.docs[1].slug, "overview-2");
    assert.equal(result.errors.length, 1);
    assert.equal(result.errors[0].section, "architecture");
    assert.equal(result.warnings.length, 1);
  });
});
