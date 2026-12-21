import type { Metadata } from "next";
import { AdminAuditLogsView } from "@/components/admin/admin-audit-logs-view";
import { requirePageAdmin } from "@/lib/auth/dal";
import { listAdminAuditLogs } from "@/lib/db/repositories/admin";

export const metadata: Metadata = {
  title: "Admin — Audit Logs",
};

export default async function AdminAuditLogsPage() {
  await requirePageAdmin();
  const initialData = await listAdminAuditLogs({ page: 1, pageSize: 20 });

  return <AdminAuditLogsView initialData={initialData} />;
}
