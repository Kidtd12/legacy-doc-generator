import type { Metadata } from "next";
import { AdminProjectsManager } from "@/components/admin/admin-projects-manager";
import { requirePageAdmin } from "@/lib/auth/dal";
import { listAdminProjects } from "@/lib/db/repositories/admin";

export const metadata: Metadata = {
  title: "Admin — Projects",
};

export default async function AdminProjectsPage() {
  await requirePageAdmin();
  const initialData = await listAdminProjects({ page: 1, pageSize: 15 });

  return <AdminProjectsManager initialData={initialData} />;
}
