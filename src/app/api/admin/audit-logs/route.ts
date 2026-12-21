import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import { listAdminAuditLogs } from "@/lib/db/repositories/admin";
import { toApiErrorResponse } from "@/lib/errors";
import { listAdminAuditLogsQuerySchema } from "@/lib/validation/admin";

export async function GET(request: Request) {
  try {
    await requireApiAdmin();
    const { searchParams } = new URL(request.url);
    const query = listAdminAuditLogsQuerySchema.parse({
      q: searchParams.get("q") ?? undefined,
      action: searchParams.get("action") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      pageSize: searchParams.get("pageSize") ?? undefined,
    });

    const result = await listAdminAuditLogs(query);
    return NextResponse.json(result);
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
