import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { projectPublicIdSchema } from "@/lib/validation/projects";
import { generateDocsBodySchema } from "@/lib/validation/documentation";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { listDocRunsForProject } from "@/lib/db/repositories/documentation";
import { generateAndPersistDocumentation } from "@/lib/documentation/service";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";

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

    const runs = await listDocRunsForProject(project.id, session.user.id);
    return NextResponse.json({ runs });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    enforceRateLimit(request, { name: "docs:generate", limit: 15, windowMs: 60_000 }, session.user.id);
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const project = await findProjectByPublicIdForUser(validId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const rawBody = await request.json().catch(() => ({}));
    const body = generateDocsBodySchema.parse(rawBody ?? {});

    const detail = await generateAndPersistDocumentation({
      project,
      userId: session.user.id,
      analysisSessionPublicId: body.analysisSessionId,
      sections: body.sections,
    });

    return NextResponse.json({ detail }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
