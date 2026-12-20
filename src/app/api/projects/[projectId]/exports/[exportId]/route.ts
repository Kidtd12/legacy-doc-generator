import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import {
  deleteExportForUser,
  getExportSummaryForUser,
} from "@/lib/db/repositories/exports";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { enforceSameOrigin } from "@/lib/security/csrf";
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

    const item = await getExportSummaryForUser(project.id, parsedExportId.data, session.user.id);
    if (!item) {
      throw new AppError("Export record not found.", 404, "EXPORT_NOT_FOUND");
    }

    return NextResponse.json({ exportItem: item });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ projectId: string; exportId: string }> }
) {
  try {
    enforceSameOrigin(request);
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

    const deleted = await deleteExportForUser(project.id, parsedExportId.data, session.user.id);
    if (!deleted) {
      throw new AppError("Export record not found.", 404, "EXPORT_NOT_FOUND");
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
