import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { projectPublicIdSchema } from "@/lib/validation/projects";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { getAnalysisSessionDetailForUser } from "@/lib/db/repositories/analysis";

type RouteContext = { params: Promise<{ projectId: string; sessionId: string }> };

export async function GET(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const { projectId, sessionId } = await context.params;

    const validProj = projectPublicIdSchema.safeParse(projectId);
    const validSess = projectPublicIdSchema.safeParse(sessionId);
    if (!validProj.success || !validSess.success) {
      throw new AppError("Invalid project or session identifier.", 400, "INVALID_ID");
    }

    const project = await findProjectByPublicIdForUser(validProj.data, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const detail = await getAnalysisSessionDetailForUser(
      project.id,
      validSess.data,
      session.user.id
    );
    if (!detail) {
      throw new AppError("Analysis session not found.", 404, "SESSION_NOT_FOUND");
    }

    return NextResponse.json({ detail });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
