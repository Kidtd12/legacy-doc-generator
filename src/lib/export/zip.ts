import JSZip from "jszip";
import { buildMarkdownFolderBundle } from "@/lib/export/markdown";
import { generatePdfExport } from "@/lib/export/pdf";
import type { ExportSourceInput, GeneratedExportArtifact } from "@/lib/export/types";
import { sanitizeArchivePath, sanitizeFilenameSegment } from "@/lib/security/sanitize";
import { EXPORT_LIMITS } from "@/types/export";

/**
 * Generates a complete, self-contained ZIP documentation archive containing:
 * - README.md & index.md
 * - Organized Markdown documentation folders
 * - Formatted PDF (project-documentation.pdf)
 * - Mermaid diagram source files (.mmd) and companion .md views
 * - metadata.json (project + run + export metadata)
 *
 * Security guarantees:
 * - Never includes .env*, credentials, private keys, or session tokens.
 * - Validates every archive entry path against ZIP Slip / traversal.
 * - Enforces entry count and uncompressed/compressed size caps.
 */
export async function generateCompleteZipExport(
  input: ExportSourceInput
): Promise<GeneratedExportArtifact> {
  const bundle = buildMarkdownFolderBundle(input, { includePdfLinkInReadme: true });
  const warnings = [...bundle.warnings];

  const zip = new JSZip();
  const root = zip.folder(bundle.rootFolder);
  if (!root) {
    throw new Error("Failed to initialize ZIP archive root folder.");
  }

  let entryCount = 0;
  let totalBytes = 0;

  for (const entry of bundle.entries) {
    if (entryCount >= EXPORT_LIMITS.maxZipEntries) {
      warnings.push(
        `Archive entry limit (${EXPORT_LIMITS.maxZipEntries}) reached; some files were omitted.`
      );
      break;
    }

    const safePath = sanitizeArchivePath(entry.path);
    if (!safePath) {
      warnings.push(`Skipped unsafe or forbidden path in archive: ${entry.path}`);
      continue;
    }

    const entryBuffer =
      typeof entry.content === "string" ? Buffer.from(entry.content, "utf8") : entry.content;
    totalBytes += entryBuffer.byteLength;
    if (totalBytes > EXPORT_LIMITS.maxArtifactBytes * 2) {
      warnings.push("Archive uncompressed size safety cap reached; remaining entries omitted.");
      break;
    }

    root.file(safePath, entryBuffer);
    entryCount += 1;
  }

  // Generate and embed formatted PDF inside the ZIP
  try {
    const pdfArtifact = await generatePdfExport(input);
    for (const w of pdfArtifact.warnings) {
      if (!warnings.includes(w)) warnings.push(w);
    }
    const safePdfPath = sanitizeArchivePath("project-documentation.pdf");
    if (safePdfPath && entryCount < EXPORT_LIMITS.maxZipEntries) {
      root.file(safePdfPath, pdfArtifact.buffer);
      entryCount += 1;
    }
  } catch (err) {
    console.error("[ZIP Export PDF Generation Warning]", err);
    warnings.push(
      "PDF generation failed while building the ZIP archive; Markdown docs and Mermaid sources are still included."
    );
  }

  const buffer = await zip.generateAsync({
    type: "nodebuffer",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
    comment: `LegacyDoc Export | Run ${input.run.publicId} | ${input.exportedAtIso}`,
  });

  if (buffer.byteLength > EXPORT_LIMITS.maxArtifactBytes) {
    throw new Error(
      `Generated ZIP exceeds the maximum allowed size of ${Math.round(
        EXPORT_LIMITS.maxArtifactBytes / (1024 * 1024)
      )} MB.`
    );
  }

  const baseName = sanitizeFilenameSegment(input.project.name, "project");
  const dateStamp = input.exportedAtIso.slice(0, 10);

  return {
    filename: `${baseName}-documentation-package-${dateStamp}.zip`,
    mimeType: "application/zip",
    buffer,
    warnings,
  };
}
