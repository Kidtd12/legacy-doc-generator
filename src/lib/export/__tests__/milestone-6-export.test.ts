import assert from "node:assert/strict";
import { describe, it } from "node:test";
import JSZip from "jszip";
import {
  buildMarkdownFolderBundle,
  generateConsolidatedMarkdownExport,
} from "@/lib/export/markdown";
import { generatePdfExport } from "@/lib/export/pdf";
import type { ExportSourceInput } from "@/lib/export/types";
import { generateCompleteZipExport } from "@/lib/export/zip";
import { ALL_EXPORT_SECTIONS } from "@/types/export";

function makeSampleInput(overrides?: Partial<ExportSourceInput>): ExportSourceInput {
  const now = "2026-12-20T12:00:00.000Z";
  return {
    project: {
      publicId: "11111111-1111-4111-8111-111111111111",
      name: "Legacy Billing API",
      description: "Automated test fixture for export verification.",
      primaryLanguage: "typescript",
      projectType: "rest_api",
      techStack: "Node.js, TypeScript, Express",
      versionLabel: "1.2.0",
    },
    run: {
      id: 10,
      publicId: "22222222-2222-4222-8222-222222222222",
      projectPublicId: "11111111-1111-4111-8111-111111111111",
      projectName: "Legacy Billing API",
      analysisSessionPublicId: "33333333-3333-4333-8333-333333333333",
      status: "completed",
      selectedSections: {},
      docCount: 6,
      diagramCount: 2,
      errorSummary: null,
      errors: [],
      warnings: [],
      completedAt: now,
      createdAt: now,
    },
    docs: [
      {
        id: 1,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: null,
        componentId: null,
        scopeType: "project_overview",
        title: "Project Overview",
        slug: "project-overview",
        markdownContent:
          "# Project Overview\n\nLegacy billing service overview.\n\n| Metric | Value |\n| :--- | :--- |\n| Files | 4 |\n| Functions | 12 |",
        status: "completed",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 2,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: null,
        componentId: null,
        scopeType: "architecture",
        title: "Architecture",
        slug: "architecture",
        markdownContent:
          "# Architecture\n\nLayered services layout.\n\n> Fact-only summary derived from AST.\n\n```ts\nexport function boot() { return true; }\n```",
        status: "completed",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 3,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: 101,
        componentId: null,
        scopeType: "file",
        title: "src/billing.ts",
        slug: "src-billing-ts",
        markdownContent: "## src/billing.ts\n\n- Handles invoices\n- Calls tax helper",
        status: "completed",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 4,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: 101,
        componentId: null,
        scopeType: "function",
        title: "calculateTotal",
        slug: "calculate-total",
        markdownContent: "### calculateTotal\n\nComputes invoice total with tax.",
        status: "completed",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 5,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: 101,
        componentId: null,
        scopeType: "class",
        title: "InvoiceService",
        slug: "invoice-service",
        markdownContent: "### InvoiceService\n\nManages invoice lifecycle.",
        status: "completed",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 6,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: null,
        componentId: null,
        scopeType: "api_reference",
        title: "API Reference",
        slug: "api-reference",
        markdownContent: "## API Endpoints\n\n| Method | Path | Handler |\n| :--- | :--- | :--- |\n| GET | /invoices | listInvoices |",
        status: "completed",
        metadata: {},
        createdAt: now,
        updatedAt: now,
      },
    ],
    diagrams: [
      {
        id: 1,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: null,
        componentId: null,
        diagramType: "class_diagram",
        title: "Class Hierarchy",
        mermaidCode: "classDiagram\n  class InvoiceService {\n    +create()\n  }",
        description: "Extracted classes and public methods.",
        status: "completed",
        createdAt: now,
      },
      {
        id: 2,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: 101,
        componentId: null,
        diagramType: "flowchart",
        title: "calculateTotal Flow",
        mermaidCode: "flowchart TD\n  A[Start] --> B[Return total]",
        description: "Static control-flow graph.",
        status: "completed",
        createdAt: now,
      },
    ],
    selectedSections: [...ALL_EXPORT_SECTIONS],
    includeDiagrams: true,
    exportedAtIso: now,
    ...overrides,
  };
}

describe("Milestone 6.1 — Markdown Export", () => {
  it("generates a consolidated Markdown document with TOC, metadata, and diagrams", () => {
    const artifact = generateConsolidatedMarkdownExport(makeSampleInput());
    const text = artifact.buffer.toString("utf8");

    assert.equal(artifact.mimeType, "text/markdown; charset=utf-8");
    assert.match(artifact.filename, /^legacy-billing-api-documentation-2026-12-20\.md$/);
    assert.match(text, /## Table of Contents/);
    assert.match(text, /Legacy Billing API/);
    assert.match(text, /```mermaid/);
    assert.match(text, /InvoiceService/);
    assert.equal(artifact.warnings.length, 0);
  });

  it("filters exported sections when only a subset is selected", () => {
    const artifact = generateConsolidatedMarkdownExport(
      makeSampleInput({ selectedSections: ["apiReference"], includeDiagrams: false })
    );
    const text = artifact.buffer.toString("utf8");

    assert.match(text, /API Endpoints/);
    assert.doesNotMatch(text, /calculateTotal Flow/);
    assert.doesNotMatch(text, /## Architecture/);
  });

  it("builds organized folder tree with README, index, .mmd files, metadata.json, and collision-safe paths", () => {
    const input = makeSampleInput();
    // Duplicate slug to confirm collision deduplication
    input.docs.push({
      ...input.docs[3]!,
      id: 99,
      title: "calculateTotal duplicate",
    });

    const bundle = buildMarkdownFolderBundle(input, { includePdfLinkInReadme: true });
    const paths = bundle.entries.map((e) => e.path);

    assert.ok(paths.includes("README.md"));
    assert.ok(paths.includes("index.md"));
    assert.ok(paths.includes("metadata.json"));
    assert.ok(paths.includes("overview/project-overview.md"));
    assert.ok(paths.includes("overview/architecture.md"));
    assert.ok(paths.includes("files/src-billing-ts.md"));
    assert.ok(paths.includes("functions/calculate-total.md"));
    assert.ok(paths.includes("functions/calculate-total-2.md"));
    assert.ok(paths.includes("classes/invoice-service.md"));
    assert.ok(paths.includes("apis/api-reference.md"));
    assert.ok(paths.includes("diagrams/class-diagram.mmd"));
    assert.ok(paths.includes("diagrams/flowcharts/calculatetotal-flow.mmd"));
    assert.ok(!paths.some((p) => p.includes("..") || p.includes(".env")));
  });

  it("emits warning when no sections match", () => {
    const artifact = generateConsolidatedMarkdownExport(
      makeSampleInput({ selectedSections: ["dependencies"], includeDiagrams: false })
    );
    assert.ok(artifact.warnings.length > 0);
  });
});

describe("Milestone 6.2 — Server-Side PDF Export", () => {
  it("generates a valid multi-page PDF with diagrams note and metadata", async () => {
    const artifact = await generatePdfExport(makeSampleInput());
    assert.equal(artifact.mimeType, "application/pdf");
    assert.match(artifact.filename, /\.pdf$/);
    assert.equal(artifact.buffer.subarray(0, 5).toString("ascii"), "%PDF-");
    assert.ok(artifact.buffer.byteLength > 2500);
    assert.ok(artifact.warnings.some((w) => w.includes("Mermaid")));
  });

  it("handles long documents, large code blocks, and missing optional sections safely", async () => {
    const longCode = Array.from({ length: 220 }, (_, i) => `const line${i} = ${i};`).join("\n");
    const longInput = makeSampleInput({
      docs: Array.from({ length: 12 }, (_, i) => ({
        id: i + 1,
        generationRunId: "22222222-2222-4222-8222-222222222222",
        sourceFileId: i + 1,
        componentId: null,
        scopeType: i === 0 ? "project_overview" : "file",
        title: `Module ${i + 1}`,
        slug: `module-${i + 1}`,
        markdownContent: `# Module ${i + 1}\n\nParagraph content for module ${i + 1}.\n\n\`\`\`ts\n${longCode}\n\`\`\``,
        status: "completed",
        metadata: {},
        createdAt: "2026-12-20T12:00:00.000Z",
        updatedAt: "2026-12-20T12:00:00.000Z",
      })),
      diagrams: [],
      includeDiagrams: false,
      project: {
        ...makeSampleInput().project,
        description: null,
        techStack: null,
        versionLabel: null,
      },
    });

    const artifact = await generatePdfExport(longInput);
    assert.equal(artifact.buffer.subarray(0, 5).toString("ascii"), "%PDF-");
    assert.ok(artifact.buffer.byteLength > 10_000);
  });
});

describe("Milestone 6.3 — Complete ZIP Export", () => {
  it("packages Markdown docs, PDF, Mermaid .mmd files, README, index, and metadata.json without secrets", async () => {
    const artifact = await generateCompleteZipExport(makeSampleInput());
    assert.equal(artifact.mimeType, "application/zip");
    assert.match(artifact.filename, /\.zip$/);

    const zip = await JSZip.loadAsync(artifact.buffer);
    const entryNames = Object.keys(zip.files).filter((k) => !zip.files[k]?.dir);

    assert.ok(entryNames.some((n) => n.endsWith("/README.md")));
    assert.ok(entryNames.some((n) => n.endsWith("/index.md")));
    assert.ok(entryNames.some((n) => n.endsWith("/metadata.json")));
    assert.ok(entryNames.some((n) => n.endsWith("/project-documentation.pdf")));
    assert.ok(entryNames.some((n) => n.endsWith("/diagrams/class-diagram.mmd")));
    assert.ok(!entryNames.some((n) => n.includes("..") || /\.env/i.test(n)));

    const pdfEntry = zip.file(entryNames.find((n) => n.endsWith("/project-documentation.pdf"))!);
    assert.ok(pdfEntry);
    const pdfBuf = await pdfEntry.async("nodebuffer");
    assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");

    const metaEntry = zip.file(entryNames.find((n) => n.endsWith("/metadata.json"))!);
    assert.ok(metaEntry);
    const metaParsed = JSON.parse(await metaEntry.async("string")) as {
      project: { name: string };
    };
    assert.equal(metaParsed.project.name, "Legacy Billing API");
  });
});
