import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import {
  deleteAdminProject,
  extractRequestIp,
  getAdminProjectDetail,
} from "@/lib/db/repositories/admin";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { projectPublicIdSchema } from "@/lib/validation/projects";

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
    await requireApiAdmin();
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const project = await getAdminProjectDetail(validId);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    return NextResponse.json({ project });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiAdmin();
    enforceRateLimit(request, { name: "admin:projects:delete", limit: 20, windowMs: 60_000 }, session.user.id);

    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const deleted = await deleteAdminProject({
      projectPublicId: validId,
      actorAdmin: { id: session.user.id, email: session.user.email },
      ipAddress: extractRequestIp(request),
    });

    if (!deleted) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
