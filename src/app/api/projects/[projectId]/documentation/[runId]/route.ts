import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { projectPublicIdSchema } from "@/lib/validation/projects";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { getDocRunDetailForUser } from "@/lib/db/repositories/documentation";

type RouteContext = { params: Promise<{ projectId: string; runId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const { projectId, runId } = await context.params;

    const validProj = projectPublicIdSchema.safeParse(projectId);
    const validRun = projectPublicIdSchema.safeParse(runId);
    if (!validProj.success || !validRun.success) {
      throw new AppError("Invalid project or documentation run identifier.", 400, "INVALID_ID");
    }

    const project = await findProjectByPublicIdForUser(validProj.data, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const detail = await getDocRunDetailForUser(project.id, validRun.data, session.user.id);
    if (!detail) {
      throw new AppError("Documentation run not found.", 404, "DOC_RUN_NOT_FOUND");
    }

    return NextResponse.json({ detail });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
