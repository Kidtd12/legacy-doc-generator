import { requireApiSession } from "@/lib/auth/dal";
import { getExportFileForUser } from "@/lib/db/repositories/exports";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { safeContentDispositionAttachment } from "@/lib/security/sanitize";
import { exportPublicIdSchema } from "@/lib/validation/export";
import { projectPublicIdSchema } from "@/lib/validation/projects";

export async function GET(
  _request: Request,
  context: { params: Promise<{ projectId: string; exportId: string }> }
) {
  try {
    const session = await requireApiSession();
    const { projectId, exportId } = await context.params;

    const parsedProjectId = projectPublicIdSchema.safeParse(projectId);
    const parsedExportId = exportPublicIdSchema.safeParse(exportId);
    if (!parsedProjectId.success || !parsedExportId.success) {
      throw new AppError("Invalid identifier.", 400, "INVALID_ID");
    }

    const project = await findProjectByPublicIdForUser(parsedProjectId.data, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const file = await getExportFileForUser(project.id, parsedExportId.data, session.user.id);
    if (!file) {
      throw new AppError("Export not found.", 404, "EXPORT_NOT_FOUND");
    }

    if (file.status !== "completed" || !file.content) {
      throw new AppError("This export file is not available for download.", 409, "EXPORT_NOT_READY");
    }

    const body = new Uint8Array(file.content);

    return new Response(body, {
      status: 200,
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": safeContentDispositionAttachment(file.filename),
        "Content-Length": String(body.byteLength),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store, max-age=0",
        ...(file.sha256Hash ? { "X-Export-SHA256": file.sha256Hash } : {}),
      },
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
