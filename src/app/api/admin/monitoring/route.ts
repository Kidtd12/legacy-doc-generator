import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import { getAdminMonitoringOverview } from "@/lib/db/repositories/admin";
import { toApiErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    await requireApiAdmin();
    const overview = await getAdminMonitoringOverview();
    return NextResponse.json(overview);
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
