import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { projectPublicIdSchema } from "@/lib/validation/projects";
import {
  findProjectByPublicIdForUser,
  syncProjectUploadStatus,
} from "@/lib/db/repositories/projects";
import {
  deleteSourceFileForUser,
  getSourceFileWithContentForUser,
} from "@/lib/db/repositories/files";
import { recordActivity } from "@/lib/db/repositories/activity";
import { enforceSameOrigin } from "@/lib/security/csrf";

type RouteContext = { params: Promise<{ projectId: string; fileId: string }> };

function parseIds(projectId: string, fileId: string): { validProjectId: string; validFileId: number } {
  const p = projectPublicIdSchema.safeParse(projectId);
  if (!p.success) {
    throw new AppError("Invalid project identifier.", 400, "INVALID_PROJECT_ID");
  }
  if (!/^\d+$/.test(fileId)) {
    throw new AppError("Invalid file identifier.", 400, "INVALID_FILE_ID");
  }
  const numericFileId = Number(fileId);
  if (!Number.isSafeInteger(numericFileId) || numericFileId <= 0) {
    throw new AppError("Invalid file identifier.", 400, "INVALID_FILE_ID");
  }
  return { validProjectId: p.data, validFileId: numericFileId };
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const { projectId, fileId } = await context.params;
    const { validProjectId, validFileId } = parseIds(projectId, fileId);

    const project = await findProjectByPublicIdForUser(validProjectId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const file = await getSourceFileWithContentForUser(
      project.id,
      validFileId,
      session.user.id
    );
    if (!file) {
      throw new AppError("Source file not found.", 404, "FILE_NOT_FOUND");
    }

    return NextResponse.json({ file });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    const { projectId, fileId } = await context.params;
    const { validProjectId, validFileId } = parseIds(projectId, fileId);

    const project = await findProjectByPublicIdForUser(validProjectId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const deleted = await deleteSourceFileForUser(project.id, validFileId, session.user.id);
    if (!deleted) {
      throw new AppError("Source file not found.", 404, "FILE_NOT_FOUND");
    }

    await syncProjectUploadStatus(project.id);
    await recordActivity({
      userId: session.user.id,
      projectId: project.id,
      action: "file_deleted",
      description: `Deleted "${deleted.relativePath}" from ${project.name}`,
    }).catch(() => undefined);

    return NextResponse.json({ ok: true, deletedId: deleted.id });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
