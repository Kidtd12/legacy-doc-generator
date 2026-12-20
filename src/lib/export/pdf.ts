import PDFDocument from "pdfkit";
import { sanitizeFilenameSegment } from "@/lib/security/sanitize";
import { EXPORT_LIMITS } from "@/types/export";
import type { StoredGeneratedDiagram, StoredGeneratedDoc } from "@/types/documentation";
import {
  SECTION_ORDER,
  SECTION_TITLES,
  filterDocsBySections,
  groupDocsBySection,
  type ExportSourceInput,
  type GeneratedExportArtifact,
} from "@/lib/export/types";

interface TocEntry {
  title: string;
  level: 1 | 2;
  pageNumber: number;
}

const COLORS = {
  navy: "#1a1e38",
  indigo: "#4f46e5",
  violet: "#7c3aed",
  slate900: "#0f172a",
  slate700: "#334155",
  slate500: "#64748b",
  slate200: "#e2e8f0",
  slate100: "#f1f5f9",
  lavender: "#eef2ff",
  codeBg: "#12162b",
  codeText: "#e2e8f0",
  warningBg: "#fffbeb",
  warningBorder: "#f59e0b",
  warningText: "#92400e",
};

const PAGE_MARGIN = 52;
const PAGE_WIDTH = 595.28; // A4 width in pt
const PAGE_HEIGHT = 841.89; // A4 height in pt
const CONTENT_WIDTH = PAGE_WIDTH - PAGE_MARGIN * 2;
const BOTTOM_LIMIT = PAGE_HEIGHT - 64;

/**
 * Strips basic inline Markdown markers for PDFKit rendering while preserving readable text.
 */
function cleanInlineMarkdown(raw: string): string {
  return raw
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1 ($2)")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    // PDFKit standard Helvetica covers Windows-1252 / Latin-1; normalize fancy symbols safely
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/—/g, "--")
    .replace(/–/g, "-")
    .replace(/•/g, "*")
    .replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, "");
}

function ensureSpace(doc: PDFKit.PDFDocument, neededHeight: number): void {
  if (doc.y + neededHeight > BOTTOM_LIMIT) {
    doc.addPage();
    doc.y = PAGE_MARGIN + 10;
  }
}

function renderCodeBlock(doc: PDFKit.PDFDocument, code: string, language?: string): void {
  const safeCode = code.replace(/[^\x09\x0a\x0d\x20-\x7e\xa0-\xff]/g, "?");
  const rawLines = safeCode.split("\n");
  const maxLines = 180;
  const displayLines = rawLines.length > maxLines ? rawLines.slice(0, maxLines) : rawLines;
  const truncated = rawLines.length > maxLines;

  // Header bar for code block
  const padX = 10;
  const padY = 8;

  // Chunk very tall code blocks across pages safely
  const maxLinesPerChunk = 34;
  for (let start = 0; start < displayLines.length; start += maxLinesPerChunk) {
    const chunkLines = displayLines.slice(start, start + maxLinesPerChunk);
    const showTruncNote = truncated && start + maxLinesPerChunk >= displayLines.length;
    const chunkText =
      chunkLines.join("\n") + (showTruncNote ? `\n... (${rawLines.length - maxLines} more lines omitted)` : "");

    doc.font("Courier").fontSize(7.8);
    const measuredHeight = doc.heightOfString(chunkText, {
      width: CONTENT_WIDTH - padX * 2,
      lineGap: 1.5,
    });
    const headerHeight = start === 0 && language ? 16 : 0;
    const boxHeight = Math.min(measuredHeight + padY * 2 + headerHeight, BOTTOM_LIMIT - PAGE_MARGIN - 20);

    ensureSpace(doc, Math.min(boxHeight + 10, 120));
    const startY = doc.y;

    doc
      .save()
      .roundedRect(PAGE_MARGIN, startY, CONTENT_WIDTH, boxHeight, 5)
      .fill(COLORS.codeBg)
      .restore();

    if (headerHeight > 0 && language) {
      doc
        .font("Helvetica-Bold")
        .fontSize(7)
        .fillColor("#a5b4fc")
        .text(language.toUpperCase(), PAGE_MARGIN + padX, startY + 5, {
          width: CONTENT_WIDTH - padX * 2,
        });
    }

    doc
      .font("Courier")
      .fontSize(7.8)
      .fillColor(COLORS.codeText)
      .text(chunkText, PAGE_MARGIN + padX, startY + padY + headerHeight, {
        width: CONTENT_WIDTH - padX * 2,
        lineGap: 1.5,
      });

    doc.y = startY + boxHeight + 10;
  }
}

function renderTable(doc: PDFKit.PDFDocument, rows: string[][]): void {
  if (rows.length === 0) return;
  const colCount = Math.max(...rows.map((r) => r.length));
  if (colCount <= 0) return;

  const colWidth = CONTENT_WIDTH / colCount;
  const padX = 6;
  const padY = 5;

  for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
    const cells = rows[rowIdx] ?? [];
    const isHeader = rowIdx === 0;
    doc.font(isHeader ? "Helvetica-Bold" : "Helvetica").fontSize(isHeader ? 8 : 7.8);

    let rowHeight = 18;
    for (let c = 0; c < colCount; c += 1) {
      const text = cleanInlineMarkdown(cells[c] ?? "");
      const h = doc.heightOfString(text, { width: Math.max(20, colWidth - padX * 2) });
      rowHeight = Math.max(rowHeight, h + padY * 2);
    }
    rowHeight = Math.min(rowHeight, 180);

    ensureSpace(doc, rowHeight + 4);
    const y = doc.y;

    // Background fill
    doc
      .save()
      .rect(PAGE_MARGIN, y, CONTENT_WIDTH, rowHeight)
      .fill(isHeader ? COLORS.lavender : rowIdx % 2 === 0 ? "#fafbff" : "#ffffff")
      .strokeColor(COLORS.slate200)
      .lineWidth(0.5)
      .stroke()
      .restore();

    for (let c = 0; c < colCount; c += 1) {
      const x = PAGE_MARGIN + c * colWidth;
      const text = cleanInlineMarkdown(cells[c] ?? "");
      doc
        .font(isHeader ? "Helvetica-Bold" : "Helvetica")
        .fontSize(isHeader ? 8 : 7.8)
        .fillColor(isHeader ? COLORS.navy : COLORS.slate700)
        .text(text, x + padX, y + padY, {
          width: Math.max(20, colWidth - padX * 2),
          height: rowHeight - padY * 2,
          ellipsis: true,
        });
    }

    doc.y = y + rowHeight;
  }
  doc.y += 10;
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function renderMarkdownContent(doc: PDFKit.PDFDocument, markdown: string): void {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const trimmed = line.trim();

    if (!trimmed) {
      doc.y += 4;
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim() || undefined;
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? "").trim().startsWith("```")) {
        codeLines.push(lines[i] ?? "");
        i += 1;
      }
      i += 1; // skip closing fence
      renderCodeBlock(doc, codeLines.join("\n"), lang);
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
      ensureSpace(doc, 14);
      doc
        .save()
        .moveTo(PAGE_MARGIN, doc.y + 4)
        .lineTo(PAGE_MARGIN + CONTENT_WIDTH, doc.y + 4)
        .strokeColor(COLORS.slate200)
        .lineWidth(0.75)
        .stroke()
        .restore();
      doc.y += 12;
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 2;
      const text = cleanInlineMarkdown(headingMatch[2] ?? "");
      const size = level === 1 ? 15 : level === 2 ? 12.5 : level === 3 ? 10.5 : 9.5;
      const color = level <= 2 ? COLORS.navy : COLORS.slate900;
      ensureSpace(doc, size + 18);
      doc.y += level <= 2 ? 8 : 5;
      doc.font("Helvetica-Bold").fontSize(size).fillColor(color).text(text, PAGE_MARGIN, doc.y, {
        width: CONTENT_WIDTH,
      });
      if (level <= 2) {
        doc
          .save()
          .moveTo(PAGE_MARGIN, doc.y + 2)
          .lineTo(PAGE_MARGIN + Math.min(180, CONTENT_WIDTH), doc.y + 2)
          .strokeColor(level === 1 ? COLORS.indigo : COLORS.slate200)
          .lineWidth(level === 1 ? 1.5 : 0.75)
          .stroke()
          .restore();
        doc.y += 7;
      } else {
        doc.y += 3;
      }
      i += 1;
      continue;
    }

    // Markdown table
    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1] ?? "")
    ) {
      const tableRows: string[][] = [parseTableRow(trimmed)];
      i += 2; // skip header & separator
      while (i < lines.length && (lines[i] ?? "").trim().includes("|")) {
        tableRows.push(parseTableRow(lines[i] ?? ""));
        i += 1;
      }
      renderTable(doc, tableRows);
      continue;
    }

    // Blockquote
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && (lines[i] ?? "").trim().startsWith(">")) {
        quoteLines.push(cleanInlineMarkdown((lines[i] ?? "").trim().replace(/^>\s?/, "")));
        i += 1;
      }
      const quoteText = quoteLines.join(" ");
      doc.font("Helvetica-Oblique").fontSize(8.8);
      const qHeight = doc.heightOfString(quoteText, { width: CONTENT_WIDTH - 22 }) + 12;
      ensureSpace(doc, Math.min(qHeight + 8, 90));
      const startY = doc.y;
      doc
        .save()
        .rect(PAGE_MARGIN, startY, CONTENT_WIDTH, qHeight)
        .fill("#f8fafc")
        .rect(PAGE_MARGIN, startY, 3, qHeight)
        .fill(COLORS.indigo)
        .restore();
      doc
        .font("Helvetica-Oblique")
        .fontSize(8.8)
        .fillColor(COLORS.slate700)
        .text(quoteText, PAGE_MARGIN + 12, startY + 6, {
          width: CONTENT_WIDTH - 22,
        });
      doc.y = startY + qHeight + 8;
      continue;
    }

    // Bullet or numbered list item
    const listMatch = /^(\s*)([-*+]|\d+\.)\s+(.*)$/.exec(line);
    if (listMatch) {
      const indentLevel = Math.min(3, Math.floor((listMatch[1]?.length ?? 0) / 2));
      const bullet = /^\d+\./.test(listMatch[2] ?? "") ? `${listMatch[2]} ` : "• ";
      const itemText = cleanInlineMarkdown(listMatch[3] ?? "");
      const safeBullet = bullet === "• " ? "- " : bullet;
      const xOffset = PAGE_MARGIN + indentLevel * 12;
      const availWidth = CONTENT_WIDTH - indentLevel * 12;
      doc.font("Helvetica").fontSize(9);
      const estH = doc.heightOfString(safeBullet + itemText, { width: availWidth });
      ensureSpace(doc, Math.min(estH + 4, 60));
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor(COLORS.slate700)
        .text(safeBullet + itemText, xOffset, doc.y, {
          width: availWidth,
          lineGap: 1.5,
        });
      doc.y += 2;
      i += 1;
      continue;
    }

    // Normal paragraph
    const paraLines: string[] = [cleanInlineMarkdown(trimmed)];
    i += 1;
    while (
      i < lines.length &&
      (lines[i] ?? "").trim() &&
      !(lines[i] ?? "").trim().startsWith("#") &&
      !(lines[i] ?? "").trim().startsWith("```") &&
      !(lines[i] ?? "").trim().startsWith(">") &&
      !/^(\s*)([-*+]|\d+\.)\s+/.test(lines[i] ?? "") &&
      !/^(-{3,}|\*{3,}|_{3,})$/.test((lines[i] ?? "").trim())
    ) {
      paraLines.push(cleanInlineMarkdown((lines[i] ?? "").trim()));
      i += 1;
    }
    const paraText = paraLines.join(" ");
    doc.font("Helvetica").fontSize(9.2);
    ensureSpace(doc, 22);
    doc.fillColor(COLORS.slate700).text(paraText, PAGE_MARGIN, doc.y, {
      width: CONTENT_WIDTH,
      lineGap: 2,
    });
    doc.y += 5;
  }
}

function drawCoverPage(
  doc: PDFKit.PDFDocument,
  input: ExportSourceInput,
  docCount: number,
  diagramCount: number
): void {
  // Deep navy hero banner matching application identity
  doc.save().rect(0, 0, PAGE_WIDTH, 320).fill(COLORS.navy).restore();
  // Accent gradient strip simulation
  doc.save().rect(0, 320, PAGE_WIDTH, 8).fill(COLORS.indigo).restore();
  doc.save().rect(PAGE_WIDTH * 0.55, 320, PAGE_WIDTH * 0.45, 8).fill(COLORS.violet).restore();

  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor("#a5b4fc")
    .text("LEGACYDOC  |  AUTOMATED TECHNICAL DOCUMENTATION", PAGE_MARGIN, 68, {
      characterSpacing: 1.4,
    });

  doc
    .font("Helvetica-Bold")
    .fontSize(30)
    .fillColor("#ffffff")
    .text(cleanInlineMarkdown(input.project.name), PAGE_MARGIN, 118, {
      width: CONTENT_WIDTH,
    });

  const subtitle = input.project.description
    ? cleanInlineMarkdown(input.project.description).slice(0, 280)
    : "Static AST-extracted technical reference, architecture overview, API documentation, dependencies, and Mermaid diagrams.";

  doc
    .font("Helvetica")
    .fontSize(12)
    .fillColor("#cbd5e1")
    .text(subtitle, PAGE_MARGIN, Math.max(doc.y + 14, 195), {
      width: CONTENT_WIDTH,
      lineGap: 3,
    });

  // Metadata card
  const cardTop = 380;
  doc
    .save()
    .roundedRect(PAGE_MARGIN, cardTop, CONTENT_WIDTH, 165, 8)
    .fill("#f8fafc")
    .strokeColor(COLORS.slate200)
    .lineWidth(1)
    .stroke()
    .restore();

  const metaItems: Array<[string, string]> = [
    ["Primary Language", input.project.primaryLanguage],
    ["Project Type", input.project.projectType],
    ["Version", input.project.versionLabel || "Not specified"],
    ["Tech Stack", input.project.techStack || "Detected from source files"],
    ["Documentation Run", input.run.publicId],
    ["Analysis Session", input.run.analysisSessionPublicId],
    ["Run Status", input.run.status.toUpperCase()],
    ["Exported Date", input.exportedAtIso.replace("T", " ").slice(0, 19) + " UTC"],
  ];

  let rowY = cardTop + 20;
  for (let idx = 0; idx < metaItems.length; idx += 2) {
    const [l1, v1] = metaItems[idx]!;
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.slate500).text(l1.toUpperCase(), PAGE_MARGIN + 22, rowY);
    doc.font("Helvetica").fontSize(9.5).fillColor(COLORS.slate900).text(cleanInlineMarkdown(v1), PAGE_MARGIN + 22, rowY + 11, { width: 215, ellipsis: true });

    const pair = metaItems[idx + 1];
    if (pair) {
      const [l2, v2] = pair;
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.slate500).text(l2.toUpperCase(), PAGE_MARGIN + 260, rowY);
      doc.font("Helvetica").fontSize(9.5).fillColor(COLORS.slate900).text(cleanInlineMarkdown(v2), PAGE_MARGIN + 260, rowY + 11, { width: 215, ellipsis: true });
    }
    rowY += 35;
  }

  // Summary metrics bar
  const statsTop = 580;
  const statBoxW = (CONTENT_WIDTH - 24) / 3;
  const stats: Array<[string, string]> = [
    [String(docCount), "Documents Exported"],
    [String(diagramCount), "Mermaid Diagrams"],
    [String(input.selectedSections.length), "Selected Sections"],
  ];
  stats.forEach(([value, label], idx) => {
    const x = PAGE_MARGIN + idx * (statBoxW + 12);
    doc
      .save()
      .roundedRect(x, statsTop, statBoxW, 74, 8)
      .fill(COLORS.lavender)
      .strokeColor("#c7d2fe")
      .lineWidth(0.8)
      .stroke()
      .restore();
    doc.font("Helvetica-Bold").fontSize(22).fillColor(COLORS.indigo).text(value, x + 12, statsTop + 16, { width: statBoxW - 24, align: "center" });
    doc.font("Helvetica").fontSize(8.5).fillColor(COLORS.slate700).text(label, x + 12, statsTop + 47, { width: statBoxW - 24, align: "center" });
  });

  doc
    .font("Helvetica")
    .fontSize(8.5)
    .fillColor(COLORS.slate500)
    .text(
      "Generated strictly from persisted MySQL analysis and documentation records. No uploaded source code was executed.",
      PAGE_MARGIN,
      745,
      { width: CONTENT_WIDTH, align: "center" }
    );
}

/**
 * Generates a structured, multi-page server-side PDF document from persisted
 * documentation and Mermaid diagrams using PDFKit.
 */
export async function generatePdfExport(
  input: ExportSourceInput
): Promise<GeneratedExportArtifact> {
  const warnings: string[] = [];
  const allFilteredDocs = filterDocsBySections(input.docs, input.selectedSections);
  const includedDocs: StoredGeneratedDoc[] = allFilteredDocs.slice(0, EXPORT_LIMITS.maxPdfDocs);
  if (allFilteredDocs.length > EXPORT_LIMITS.maxPdfDocs) {
    warnings.push(
      `PDF capped at ${EXPORT_LIMITS.maxPdfDocs} of ${allFilteredDocs.length} documents to prevent oversized output. Use Markdown or ZIP export for the full archive.`
    );
  }

  const includedDiagrams: StoredGeneratedDiagram[] = input.includeDiagrams
    ? input.diagrams.slice(0, EXPORT_LIMITS.maxDiagramCount)
    : [];
  if (input.includeDiagrams && input.diagrams.length > EXPORT_LIMITS.maxDiagramCount) {
    warnings.push(
      `PDF capped at ${EXPORT_LIMITS.maxDiagramCount} of ${input.diagrams.length} diagrams.`
    );
  }

  if (includedDiagrams.length > 0) {
    warnings.push(
      "Mermaid diagrams are embedded as formatted Mermaid source specifications in the PDF because headless browser rasterization is not bundled on the server. Standalone .mmd files are included in the ZIP export."
    );
  }

  const grouped = groupDocsBySection(includedDocs);

  const buffer = await new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: "A4",
      margin: PAGE_MARGIN,
      bufferPages: true,
      info: {
        Title: `${input.project.name} - Technical Documentation`,
        Author: "LegacyDoc Automated Legacy Code Documentation Generator",
        Subject: `Technical Documentation (Run ${input.run.publicId})`,
        Creator: "LegacyDoc",
      },
    });

    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    // Track page index (1-based inside buffered pages)
    let pageCounter = 1;
    doc.on("pageAdded", () => {
      pageCounter += 1;
    });

    // Page 1: Cover page
    drawCoverPage(doc, input, includedDocs.length, includedDiagrams.length);

    // Page 2: Reserved for Table of Contents (filled after content pages are laid out)
    doc.addPage();
    const tocPageIndex = 1; // 0-based index for switchToPage

    const tocEntries: TocEntry[] = [];

    if (includedDocs.length === 0 && includedDiagrams.length === 0) {
      doc.addPage();
      doc.font("Helvetica-Bold").fontSize(14).fillColor(COLORS.navy).text("No Content Selected", PAGE_MARGIN, PAGE_MARGIN + 20);
      doc.font("Helvetica").fontSize(10).fillColor(COLORS.slate700).text("No generated documents or diagrams matched the selected export options.", PAGE_MARGIN, doc.y + 8);
    }

    // Major sections with page breaks
    let sectionNumber = 1;
    for (const section of SECTION_ORDER) {
      const sectionDocs = grouped.get(section) ?? [];
      if (sectionDocs.length === 0) continue;

      doc.addPage();
      const startPage = pageCounter;
      const sectionTitle = `${sectionNumber}. ${SECTION_TITLES[section]}`;
      tocEntries.push({ title: sectionTitle, level: 1, pageNumber: startPage });

      // Section banner
      doc
        .save()
        .roundedRect(PAGE_MARGIN, PAGE_MARGIN, CONTENT_WIDTH, 38, 6)
        .fill(COLORS.lavender)
        .rect(PAGE_MARGIN, PAGE_MARGIN, 4, 38)
        .fill(COLORS.indigo)
        .restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(15)
        .fillColor(COLORS.navy)
        .text(sectionTitle, PAGE_MARGIN + 16, PAGE_MARGIN + 11, {
          width: CONTENT_WIDTH - 24,
        });
      doc.y = PAGE_MARGIN + 52;

      for (let dIdx = 0; dIdx < sectionDocs.length; dIdx += 1) {
        const entry = sectionDocs[dIdx]!;
        if (sectionDocs.length > 1) {
          ensureSpace(doc, 40);
          tocEntries.push({
            title: cleanInlineMarkdown(entry.title).slice(0, 72),
            level: 2,
            pageNumber: pageCounter,
          });
        }
        renderMarkdownContent(doc, entry.markdownContent);
        if (dIdx < sectionDocs.length - 1) {
          doc.y += 10;
          ensureSpace(doc, 16);
          doc
            .save()
            .moveTo(PAGE_MARGIN, doc.y)
            .lineTo(PAGE_MARGIN + CONTENT_WIDTH, doc.y)
            .strokeColor(COLORS.slate200)
            .lineWidth(0.6)
            .stroke()
            .restore();
          doc.y += 12;
        }
      }

      sectionNumber += 1;
    }

    // Diagrams section
    if (includedDiagrams.length > 0) {
      doc.addPage();
      const diagSectionTitle = `${sectionNumber}. Architecture & Mermaid Diagrams`;
      tocEntries.push({ title: diagSectionTitle, level: 1, pageNumber: pageCounter });

      doc
        .save()
        .roundedRect(PAGE_MARGIN, PAGE_MARGIN, CONTENT_WIDTH, 38, 6)
        .fill(COLORS.lavender)
        .rect(PAGE_MARGIN, PAGE_MARGIN, 4, 38)
        .fill(COLORS.violet)
        .restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(15)
        .fillColor(COLORS.navy)
        .text(diagSectionTitle, PAGE_MARGIN + 16, PAGE_MARGIN + 11, {
          width: CONTENT_WIDTH - 24,
        });
      doc.y = PAGE_MARGIN + 50;

      // Explicit limitation callout
      doc
        .save()
        .roundedRect(PAGE_MARGIN, doc.y, CONTENT_WIDTH, 42, 5)
        .fill(COLORS.warningBg)
        .strokeColor(COLORS.warningBorder)
        .lineWidth(0.8)
        .stroke()
        .restore();
      doc
        .font("Helvetica-Bold")
        .fontSize(8)
        .fillColor(COLORS.warningText)
        .text("Diagram Rendering Note:", PAGE_MARGIN + 10, doc.y + 8);
      doc
        .font("Helvetica")
        .fontSize(7.8)
        .fillColor(COLORS.warningText)
        .text(
          "Server-side PDF generation embeds the validated Mermaid source specification below instead of rasterized images (no headless browser runtime is required). Download the Complete ZIP export for standalone .mmd diagram files, or export SVGs from the interactive Diagram Viewer.",
          PAGE_MARGIN + 10,
          doc.y + 18,
          { width: CONTENT_WIDTH - 20 }
        );
      doc.y += 56;

      for (const diag of includedDiagrams) {
        ensureSpace(doc, 90);
        tocEntries.push({
          title: cleanInlineMarkdown(diag.title).slice(0, 72),
          level: 2,
          pageNumber: pageCounter,
        });

        doc
          .font("Helvetica-Bold")
          .fontSize(11)
          .fillColor(COLORS.navy)
          .text(cleanInlineMarkdown(diag.title), PAGE_MARGIN, doc.y, {
            width: CONTENT_WIDTH,
          });
        doc
          .font("Helvetica")
          .fontSize(8)
          .fillColor(COLORS.indigo)
          .text(`Type: ${diag.diagramType.replaceAll("_", " ")}`, PAGE_MARGIN, doc.y + 2);
        if (diag.description) {
          doc
            .font("Helvetica")
            .fontSize(8.8)
            .fillColor(COLORS.slate700)
            .text(cleanInlineMarkdown(diag.description), PAGE_MARGIN, doc.y + 3, {
              width: CONTENT_WIDTH,
            });
        }
        doc.y += 6;
        renderCodeBlock(doc, diag.mermaidCode, "mermaid");
        doc.y += 6;
      }
    }

    // Fill Table of Contents page
    const range = doc.bufferedPageRange();
    const totalPages = range.count;
    doc.switchToPage(tocPageIndex);
    doc.y = PAGE_MARGIN + 10;
    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor(COLORS.navy)
      .text("Table of Contents", PAGE_MARGIN, doc.y);
    doc
      .save()
      .moveTo(PAGE_MARGIN, doc.y + 4)
      .lineTo(PAGE_MARGIN + 120, doc.y + 4)
      .strokeColor(COLORS.indigo)
      .lineWidth(2)
      .stroke()
      .restore();
    doc.y += 20;

    const maxTocLines = 36;
    const shownToc = tocEntries.slice(0, maxTocLines);
    for (const item of shownToc) {
      const indent = item.level === 2 ? 18 : 0;
      doc
        .font(item.level === 1 ? "Helvetica-Bold" : "Helvetica")
        .fontSize(item.level === 1 ? 10 : 8.5)
        .fillColor(item.level === 1 ? COLORS.slate900 : COLORS.slate700);
      const y = doc.y;
      doc.text(item.title, PAGE_MARGIN + indent, y, {
        width: CONTENT_WIDTH - indent - 48,
        ellipsis: true,
        lineBreak: false,
      });
      doc
        .font("Helvetica")
        .fontSize(item.level === 1 ? 9.5 : 8.5)
        .fillColor(COLORS.slate500)
        .text(String(item.pageNumber), PAGE_MARGIN + CONTENT_WIDTH - 40, y, {
          width: 40,
          align: "right",
          lineBreak: false,
        });
      doc.y = y + (item.level === 1 ? 19 : 14.5);
    }
    if (tocEntries.length > maxTocLines) {
      doc
        .font("Helvetica-Oblique")
        .fontSize(8.5)
        .fillColor(COLORS.slate500)
        .text(`... and ${tocEntries.length - maxTocLines} additional subsection(s).`, PAGE_MARGIN, doc.y + 6);
    }

    // Running headers and footers on all pages except cover (index 0)
    const headerTitle = cleanInlineMarkdown(input.project.name).slice(0, 60);
    for (let p = 1; p < totalPages; p += 1) {
      doc.switchToPage(p);
      // Save/restore margins carefully so header/footer never trigger page breaks
      const savedBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(COLORS.slate500)
        .text(`${headerTitle}  —  Technical Documentation`, PAGE_MARGIN, 22, {
          width: CONTENT_WIDTH * 0.7,
          lineBreak: false,
        })
        .text(`Run ${input.run.publicId.slice(0, 8)}`, PAGE_MARGIN + CONTENT_WIDTH * 0.7, 22, {
          width: CONTENT_WIDTH * 0.3,
          align: "right",
          lineBreak: false,
        });
      doc
        .save()
        .moveTo(PAGE_MARGIN, 34)
        .lineTo(PAGE_MARGIN + CONTENT_WIDTH, 34)
        .strokeColor(COLORS.slate200)
        .lineWidth(0.5)
        .stroke()
        .restore();

      doc
        .save()
        .moveTo(PAGE_MARGIN, PAGE_HEIGHT - 42)
        .lineTo(PAGE_MARGIN + CONTENT_WIDTH, PAGE_HEIGHT - 42)
        .strokeColor(COLORS.slate200)
        .lineWidth(0.5)
        .stroke()
        .restore();
      doc
        .font("Helvetica")
        .fontSize(7.5)
        .fillColor(COLORS.slate500)
        .text("LegacyDoc — Automated Legacy Code Documentation Generator", PAGE_MARGIN, PAGE_HEIGHT - 34, {
          width: CONTENT_WIDTH * 0.75,
          lineBreak: false,
        })
        .text(`Page ${p + 1} of ${totalPages}`, PAGE_MARGIN + CONTENT_WIDTH * 0.75, PAGE_HEIGHT - 34, {
          width: CONTENT_WIDTH * 0.25,
          align: "right",
          lineBreak: false,
        });

      doc.page.margins.bottom = savedBottomMargin;
    }

    doc.flushPages();
    doc.end();
  });

  const baseName = sanitizeFilenameSegment(input.project.name, "project");
  const dateStamp = input.exportedAtIso.slice(0, 10);

  return {
    filename: `${baseName}-documentation-${dateStamp}.pdf`,
    mimeType: "application/pdf",
    buffer,
    warnings,
  };
}
