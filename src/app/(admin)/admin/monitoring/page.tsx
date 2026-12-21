import type { Metadata } from "next";
import { AdminMonitoringView } from "@/components/admin/admin-monitoring-view";
import { requirePageAdmin } from "@/lib/auth/dal";
import { getAdminMonitoringOverview } from "@/lib/db/repositories/admin";

export const metadata: Metadata = {
  title: "Admin — Monitoring",
};

export default async function AdminMonitoringPage() {
  await requirePageAdmin();
  const overview = await getAdminMonitoringOverview();

  return <AdminMonitoringView data={overview} />;
}
