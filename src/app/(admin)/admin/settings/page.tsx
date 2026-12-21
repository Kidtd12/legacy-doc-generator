import type { Metadata } from "next";
import { SettingsForms } from "@/components/auth/settings-forms";
import { requirePageAdmin } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Admin — Settings",
};

export default async function AdminSettingsPage() {
  const admin = await requirePageAdmin();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">
          Administrator Settings
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your administrator profile, password, and account credentials.
        </p>
      </div>
      <SettingsForms user={admin} />
    </div>
  );
}
