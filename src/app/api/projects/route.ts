import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import {
  createProjectSchema,
  listProjectsQuerySchema,
} from "@/lib/validation/projects";
import {
  createProject,
  listProjectsForUser,
} from "@/lib/db/repositories/projects";
import { recordActivity } from "@/lib/db/repositories/activity";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function GET(request: Request) {
  try {
    const session = await requireApiSession();
    const { searchParams } = new URL(request.url);
    const query = listProjectsQuerySchema.parse({
      q: searchParams.get("q") ?? undefined,
      language: searchParams.get("language") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      projectType: searchParams.get("projectType") ?? undefined,
      sort: searchParams.get("sort") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });

    const result = await listProjectsForUser(session.user.id, query);
    return NextResponse.json(result);
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    enforceRateLimit(request, { name: "projects:create", limit: 30, windowMs: 60_000 }, session.user.id);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = createProjectSchema.parse(body);
    const project = await createProject(session.user.id, input);

    await recordActivity({
      userId: session.user.id,
      projectId: project.id,
      action: "project_created",
      description: `Created project "${project.name}"`,
      metadata: { primaryLanguage: project.primaryLanguage, projectType: project.projectType },
    }).catch(() => undefined);

    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
