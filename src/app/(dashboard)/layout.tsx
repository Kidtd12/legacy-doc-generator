import { AppShell } from "@/components/layout/app-shell";
import { requirePageUser } from "@/lib/auth/dal";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requirePageUser();
  return <AppShell user={user}>{children}</AppShell>;
}
