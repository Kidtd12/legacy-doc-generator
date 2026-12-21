import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import { listAdminProjects } from "@/lib/db/repositories/admin";
import { toApiErrorResponse } from "@/lib/errors";
import { listAdminProjectsQuerySchema } from "@/lib/validation/admin";

export async function GET(request: Request) {
  try {
    await requireApiAdmin();
    const { searchParams } = new URL(request.url);
    const query = listAdminProjectsQuerySchema.parse({
      q: searchParams.get("q") ?? undefined,
      language: searchParams.get("language") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });

    const result = await listAdminProjects(query);
    return NextResponse.json(result);
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
