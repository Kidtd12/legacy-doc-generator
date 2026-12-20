import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { listExportsForProject } from "@/lib/db/repositories/exports";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { runProjectExport } from "@/lib/export/service";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { createExportBodySchema } from "@/lib/validation/export";
import { projectPublicIdSchema } from "@/lib/validation/projects";

export async function GET(
  _request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    const session = await requireApiSession();
    const { projectId } = await context.params;
    const parsedProjectId = projectPublicIdSchema.safeParse(projectId);
    if (!parsedProjectId.success) {
      throw new AppError("Invalid project ID.", 400, "INVALID_PROJECT_ID");
    }

    const project = await findProjectByPublicIdForUser(parsedProjectId.data, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const exportsList = await listExportsForProject(project.id, session.user.id);
    return NextResponse.json({ exports: exportsList });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ projectId: string }> }
) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    enforceRateLimit(request, { name: "exports:create", limit: 20, windowMs: 60_000 }, session.user.id);

    const { projectId } = await context.params;
    const parsedProjectId = projectPublicIdSchema.safeParse(projectId);
    if (!parsedProjectId.success) {
      throw new AppError("Invalid project ID.", 400, "INVALID_PROJECT_ID");
    }

    const rawBody: unknown = await request.json().catch(() => null);
    const parsed = createExportBodySchema.safeParse(rawBody);
    if (!parsed.success) {
      throw parsed.error;
    }

    const created = await runProjectExport({
      projectPublicId: parsedProjectId.data,
      userId: session.user.id,
      format: parsed.data.format,
      documentationRunId: parsed.data.documentationRunId,
      sections: parsed.data.sections,
      includeDiagrams: parsed.data.includeDiagrams,
    });

    return NextResponse.json({ exportItem: created }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
