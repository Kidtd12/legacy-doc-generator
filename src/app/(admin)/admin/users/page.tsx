import type { Metadata } from "next";
import { AdminUsersManager } from "@/components/admin/admin-users-manager";
import { requirePageAdmin } from "@/lib/auth/dal";
import { listAdminUsers } from "@/lib/db/repositories/admin";

export const metadata: Metadata = {
  title: "Admin — Users",
};

export default async function AdminUsersPage() {
  const admin = await requirePageAdmin();
  const initialData = await listAdminUsers({ page: 1, pageSize: 15 });

  return <AdminUsersManager initialData={initialData} currentAdminId={admin.id} />;
}
