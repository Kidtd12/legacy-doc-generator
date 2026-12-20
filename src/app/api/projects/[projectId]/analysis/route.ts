import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { projectPublicIdSchema } from "@/lib/validation/projects";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { listAnalysisSessionsForProject } from "@/lib/db/repositories/analysis";
import { runProjectAnalysis } from "@/lib/analyzer/orchestrator";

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

    const sessions = await listAnalysisSessionsForProject(project.id, session.user.id);
    return NextResponse.json({ sessions });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(_request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const project = await findProjectByPublicIdForUser(validId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const detail = await runProjectAnalysis(project, session.user.id);
    return NextResponse.json({ detail }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
