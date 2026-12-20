import type { Metadata } from "next";
import { SettingsForms } from "@/components/auth/settings-forms";
import { requirePageUser } from "@/lib/auth/dal";

export const metadata: Metadata = {
  title: "Account Settings",
};

export default async function SettingsPage() {
  const user = await requirePageUser();

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Account Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">
          Manage your profile, password, and account data.
        </p>
      </div>
      <SettingsForms user={user} />
    </div>
  );
}
