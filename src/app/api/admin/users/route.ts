import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import { listAdminUsers } from "@/lib/db/repositories/admin";
import { toApiErrorResponse } from "@/lib/errors";
import { listAdminUsersQuerySchema } from "@/lib/validation/admin";

export async function GET(request: Request) {
  try {
    await requireApiAdmin();
    const { searchParams } = new URL(request.url);
    const query = listAdminUsersQuerySchema.parse({
      q: searchParams.get("q") ?? undefined,
      role: searchParams.get("role") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });

    const result = await listAdminUsers(query);
    return NextResponse.json(result);
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
