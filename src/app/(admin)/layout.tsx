import { AdminShell } from "@/components/admin/admin-shell";
import { requirePageAdmin } from "@/lib/auth/dal";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const admin = await requirePageAdmin();
  return <AdminShell user={admin}>{children}</AdminShell>;
}
