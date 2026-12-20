import { recordActivity } from "@/lib/db/repositories/activity";
import {
  getDocRunDetailForUser,
  listDocRunsForProject,
} from "@/lib/db/repositories/documentation";
import {
  completeExportRecord,
  createExportRecord,
  failExportRecord,
  getExportSummaryForUser,
} from "@/lib/db/repositories/exports";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { AppError } from "@/lib/errors";
import { generateConsolidatedMarkdownExport } from "@/lib/export/markdown";
import { generatePdfExport } from "@/lib/export/pdf";
import type { ExportSourceInput, GeneratedExportArtifact } from "@/lib/export/types";
import { generateCompleteZipExport } from "@/lib/export/zip";
import { sanitizeFilenameSegment } from "@/lib/security/sanitize";
import {
  ALL_EXPORT_SECTIONS,
  EXPORT_LIMITS,
  type DocumentationExportSummary,
  type ExportFormat,
  type ExportSectionKey,
} from "@/types/export";

const DEFAULT_MIME: Record<ExportFormat, string> = {
  markdown: "text/markdown; charset=utf-8",
  pdf: "application/pdf",
  zip: "application/zip",
};

const DEFAULT_EXT: Record<ExportFormat, string> = {
  markdown: "md",
  pdf: "pdf",
  zip: "zip",
};

export async function runProjectExport(input: {
  projectPublicId: string;
  userId: number;
  format: ExportFormat;
  documentationRunId?: string;
  sections?: ExportSectionKey[];
  includeDiagrams?: boolean;
}): Promise<DocumentationExportSummary> {
  const project = await findProjectByPublicIdForUser(input.projectPublicId, input.userId);
  if (!project) {
    throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
  }

  let runPublicId = input.documentationRunId;
  if (!runPublicId) {
    const runs = await listDocRunsForProject(project.id, input.userId);
    const usable = runs.find((r) => r.status === "completed" || r.status === "partial");
    if (!usable) {
      throw new AppError(
        "No completed documentation run exists for this project yet. Generate documentation first.",
        400,
        "DOCUMENTATION_REQUIRED"
      );
    }
    runPublicId = usable.publicId;
  }

  const docDetail = await getDocRunDetailForUser(project.id, runPublicId, input.userId);
  if (!docDetail) {
    throw new AppError("Documentation run not found for this project.", 404, "DOC_RUN_NOT_FOUND");
  }

  if (docDetail.run.status === "failed") {
    throw new AppError(
      "Cannot export a failed documentation run. Please regenerate documentation first.",
      400,
      "DOC_RUN_FAILED"
    );
  }

  const selectedSections =
    input.sections && input.sections.length > 0 ? input.sections : [...ALL_EXPORT_SECTIONS];
  const includeDiagrams = input.includeDiagrams ?? true;
  const exportedAtIso = new Date().toISOString();
  const baseName = sanitizeFilenameSegment(project.name, "project");
  const placeholderFilename = `${baseName}-documentation-${exportedAtIso.slice(0, 10)}.${DEFAULT_EXT[input.format]}`;

  const created = await createExportRecord({
    projectId: project.id,
    documentationRunDbId: docDetail.run.id,
    documentationRunPublicId: docDetail.run.publicId,
    userId: input.userId,
    exportFormat: input.format,
    selectedSections,
    includeDiagrams,
    filename: placeholderFilename,
    mimeType: DEFAULT_MIME[input.format],
  });

  const sourceInput: ExportSourceInput = {
    project: {
      publicId: project.publicId,
      name: project.name,
      description: project.description,
      primaryLanguage: project.primaryLanguage,
      projectType: project.projectType,
      techStack: project.techStack,
      versionLabel: project.versionLabel,
    },
    run: docDetail.run,
    docs: docDetail.docs,
    diagrams: docDetail.diagrams,
    selectedSections,
    includeDiagrams,
    exportedAtIso,
  };

  try {
    let artifact: GeneratedExportArtifact;
    if (input.format === "markdown") {
      artifact = generateConsolidatedMarkdownExport(sourceInput);
    } else if (input.format === "pdf") {
      artifact = await generatePdfExport(sourceInput);
    } else {
      artifact = await generateCompleteZipExport(sourceInput);
    }

    if (artifact.buffer.byteLength > EXPORT_LIMITS.maxArtifactBytes) {
      throw new Error(
        `Exported file exceeds the ${Math.round(
          EXPORT_LIMITS.maxArtifactBytes / (1024 * 1024)
        )} MB limit.`
      );
    }

    await completeExportRecord({
      exportId: created.id,
      filename: artifact.filename,
      mimeType: artifact.mimeType,
      content: artifact.buffer,
      warnings: artifact.warnings,
    });

    await recordActivity({
      userId: input.userId,
      projectId: project.id,
      action: "documentation_exported",
      description: `Exported ${input.format.toUpperCase()} documentation for ${project.name}`,
      metadata: {
        exportId: created.publicId,
        format: input.format,
        sizeBytes: artifact.buffer.byteLength,
        documentationRunId: docDetail.run.publicId,
      },
    });
  } catch (err) {
    console.error("[Export Generation Failed]", err);
    const safeMessage =
      err instanceof AppError
        ? err.message
        : err instanceof Error && err.message.includes("exceeds the")
          ? err.message
          : "Export generation failed due to an internal processing error.";
    await failExportRecord(created.id, safeMessage);
    throw new AppError(safeMessage, 500, "EXPORT_GENERATION_FAILED");
  }

  const summary = await getExportSummaryForUser(project.id, created.publicId, input.userId);
  if (!summary) {
    throw new AppError("Export completed but could not be loaded.", 500, "EXPORT_READ_FAILED");
  }
  return summary;
}
