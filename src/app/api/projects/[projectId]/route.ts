import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import {
  projectPublicIdSchema,
  updateProjectSchema,
} from "@/lib/validation/projects";
import {
  deleteProjectForUser,
  findProjectByPublicIdForUser,
  updateProjectForUser,
} from "@/lib/db/repositories/projects";
import { recordActivity } from "@/lib/db/repositories/activity";
import { enforceSameOrigin } from "@/lib/security/csrf";

type RouteContext = { params: Promise<{ projectId: string }> };

function parseProjectId(raw: string): string {
  const parsed = projectPublicIdSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("Invalid project identifier.", 400, "INVALID_PROJECT_ID");
  }
  return parsed.data;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const project = await findProjectByPublicIdForUser(validId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    return NextResponse.json({ project });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = updateProjectSchema.parse(body);
    const updated = await updateProjectForUser(validId, session.user.id, input);
    if (!updated) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    await recordActivity({
      userId: session.user.id,
      projectId: updated.id,
      action: "project_updated",
      description: `Updated project "${updated.name}"`,
    }).catch(() => undefined);

    return NextResponse.json({ project: updated });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const existing = await findProjectByPublicIdForUser(validId, session.user.id);
    if (!existing) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    await deleteProjectForUser(validId, session.user.id);

    await recordActivity({
      userId: session.user.id,
      projectId: null,
      action: "project_deleted",
      description: `Deleted project "${existing.name}"`,
      metadata: { fileCount: existing.fileCount },
    }).catch(() => undefined);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
