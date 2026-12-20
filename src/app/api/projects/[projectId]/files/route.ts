import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import {
  duplicateStrategySchema,
  projectPublicIdSchema,
} from "@/lib/validation/projects";
import { findProjectByPublicIdForUser } from "@/lib/db/repositories/projects";
import { listSourceFilesForProject } from "@/lib/db/repositories/files";
import { processProjectUpload } from "@/lib/uploads/service";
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

export async function GET(request: Request, context: RouteContext) {
  try {
    const session = await requireApiSession();
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const project = await findProjectByPublicIdForUser(validId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const { searchParams } = new URL(request.url);
    const search = searchParams.get("q") ?? "";
    const files = await listSourceFilesForProject(project.id, session.user.id, search);

    return NextResponse.json({
      files,
      total: files.length,
      totalSizeBytes: files.reduce((sum, f) => sum + f.sizeBytes, 0),
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    enforceRateLimit(request, { name: "files:upload", limit: 30, windowMs: 60_000 }, session.user.id);
    const { projectId } = await context.params;
    const validId = parseProjectId(projectId);

    const project = await findProjectByPublicIdForUser(validId, session.user.id);
    if (!project) {
      throw new AppError("Project not found.", 404, "PROJECT_NOT_FOUND");
    }

    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.includes("multipart/form-data")) {
      throw new AppError(
        "Expected multipart/form-data file upload request.",
        400,
        "INVALID_CONTENT_TYPE"
      );
    }

    const formData = await request.formData();
    const rawFiles = formData.getAll("files");
    const files = rawFiles.filter((entry): entry is File => entry instanceof File);

    const relativePaths = formData
      .getAll("paths")
      .map((entry) => (typeof entry === "string" ? entry : ""));

    const duplicateStrategy = duplicateStrategySchema.parse(
      formData.get("duplicateStrategy") ?? "skip"
    );

    const summary = await processProjectUpload({
      project,
      userId: session.user.id,
      files,
      relativePaths,
      duplicateStrategy,
    });

    return NextResponse.json({ summary }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
