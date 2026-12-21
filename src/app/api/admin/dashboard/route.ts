import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import {
  getAdminDashboardStats,
  listAdminAuditLogs,
  listAdminUsers,
  listRecentAdminActivity,
} from "@/lib/db/repositories/admin";
import { toApiErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    await requireApiAdmin();
    const [stats, recentUsers, recentActivity, recentAuditLogs] = await Promise.all([
      getAdminDashboardStats(),
      listAdminUsers({ page: 1, pageSize: 6 }),
      listRecentAdminActivity(10),
      listAdminAuditLogs({ page: 1, pageSize: 8 }),
    ]);

    return NextResponse.json({
      stats,
      recentUsers: recentUsers.items,
      recentActivity,
      recentAuditLogs: recentAuditLogs.items,
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
