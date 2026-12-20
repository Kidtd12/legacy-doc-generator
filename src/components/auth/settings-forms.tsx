"use client";

import { useRouter } from "next/navigation";
import { Moon, Palette, Shield, Sun, Trash2, User } from "lucide-react";
import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn, getInitials } from "@/lib/utils";
import type { ApiErrorPayload, PublicUser } from "@/types/domain";

type SettingsTab = "profile" | "appearance" | "security" | "danger";

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function SettingsForms({ user }: { user: PublicUser }) {
  const router = useRouter();
  const isDark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  const [tab, setTab] = useState<SettingsTab>("profile");

  // Profile state
  const [name, setName] = useState(user.name);
  const [email, setEmail] = useState(user.email);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{
    type: "success" | "danger";
    text: string;
  } | null>(null);
  const [profileErrors, setProfileErrors] = useState<Record<string, string[]>>({});

  // Password state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{
    type: "success" | "danger";
    text: string;
  } | null>(null);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string[]>>({});

  // Delete state
  const [deletePassword, setDeletePassword] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function setTheme(dark: boolean) {
    document.documentElement.classList.toggle("dark", dark);
    try {
      localStorage.setItem("ldg-theme", dark ? "dark" : "light");
    } catch {
      // ignore storage restrictions
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    setProfileErrors({});

    try {
      const response = await fetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email }),
      });
      const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;

      if (!response.ok) {
        setProfileMessage({
          type: "danger",
          text: payload?.error?.message ?? "Failed to update profile.",
        });
        setProfileErrors(payload?.error?.fields ?? {});
        return;
      }

      setProfileMessage({ type: "success", text: "Profile updated successfully." });
      router.refresh();
    } catch {
      setProfileMessage({ type: "danger", text: "Network error while saving profile." });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPasswordSaving(true);
    setPasswordMessage(null);
    setPasswordErrors({});

    try {
      const response = await fetch("/api/auth/password", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
      });
      const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;

      if (!response.ok) {
        setPasswordMessage({
          type: "danger",
          text: payload?.error?.message ?? "Failed to update password.",
        });
        setPasswordErrors(payload?.error?.fields ?? {});
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({
        type: "success",
        text: "Password updated. Other active sessions have been signed out.",
      });
    } catch {
      setPasswordMessage({ type: "danger", text: "Network error while changing password." });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleDeleteAccount(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setDeleteError(null);
    setDeleting(true);

    try {
      const response = await fetch("/api/auth/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: deletePassword }),
      });
      const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;

      if (!response.ok) {
        setDeleteError(payload?.error?.message ?? "Unable to delete account.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setDeleteError("Network error while deleting account.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Segmented Tabs matching reference */}
      <div className="flex items-center gap-1 border-b border-border overflow-x-auto">
        {(
          [
            { id: "profile", label: "Profile", icon: User },
            { id: "appearance", label: "Appearance", icon: Palette },
            { id: "security", label: "Security", icon: Shield },
            { id: "danger", label: "Danger Zone", icon: Trash2 },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium whitespace-nowrap transition-colors cursor-pointer",
                active
                  ? item.id === "danger"
                    ? "border-danger text-danger"
                    : "border-accent text-accent"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "profile" ? (
        <Card>
          <CardHeader>
            <CardTitle>Profile Information</CardTitle>
            <CardDescription>Manage your account display name and email address.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleProfileSubmit} className="space-y-5" noValidate>
              {profileMessage ? (
                <Alert variant={profileMessage.type}>{profileMessage.text}</Alert>
              ) : null}

              <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-4 border-b border-border">
                <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-2xl font-bold text-white shadow-lg">
                  {getInitials(name || user.name)}
                </div>
                <div>
                  <p className="text-base font-bold text-foreground">{user.name}</p>
                  <p className="text-xs text-muted-foreground">{user.email}</p>
                  <span className="mt-2 inline-flex items-center rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-semibold text-accent">
                    Developer Account
                  </span>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="settings-name"
                  label="Full name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  error={profileErrors.name?.[0]}
                  required
                />
                <Input
                  id="settings-email"
                  type="email"
                  label="Email address"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  error={profileErrors.email?.[0]}
                  required
                />
              </div>

              <div className="flex justify-end">
                <Button type="submit" loading={profileSaving}>
                  {profileSaving ? "Saving..." : "Save Changes"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : tab === "appearance" ? (
        <Card>
          <CardHeader>
            <CardTitle>Theme Appearance</CardTitle>
            <CardDescription>
              Choose how LegacyDoc looks across your workspace. The IDE code viewer stays crisp dark for readability.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => setTheme(false)}
              className={cn(
                "rounded-2xl border-2 p-4 text-left transition-all cursor-pointer",
                !isDark
                  ? "border-accent bg-accent-soft/40 shadow-sm"
                  : "border-border bg-background hover:border-border-strong"
              )}
            >
              <div className="mb-3 h-20 rounded-xl border border-slate-200 bg-[#f4f5fb] flex overflow-hidden">
                <div className="w-8 bg-[#1a1e38]" />
                <div className="flex-1 p-2 space-y-1.5">
                  <div className="h-2.5 w-16 rounded bg-slate-300" />
                  <div className="h-7 rounded-md bg-white border border-slate-200" />
                </div>
              </div>
              <div className="flex items-center gap-2 font-semibold text-sm text-foreground">
                <Sun className="h-4 w-4 text-amber-500" />
                Light Mode
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Clean lavender-white canvas with navy sidebar.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTheme(true)}
              className={cn(
                "rounded-2xl border-2 p-4 text-left transition-all cursor-pointer",
                isDark
                  ? "border-accent bg-accent-soft/40 shadow-sm"
                  : "border-border bg-background hover:border-border-strong"
              )}
            >
              <div className="mb-3 h-20 rounded-xl border border-slate-700 bg-[#0d1021] flex overflow-hidden">
                <div className="w-8 bg-[#11152a] border-r border-slate-800" />
                <div className="flex-1 p-2 space-y-1.5">
                  <div className="h-2.5 w-16 rounded bg-slate-600" />
                  <div className="h-7 rounded-md bg-[#151a33] border border-slate-700" />
                </div>
              </div>
              <div className="flex items-center gap-2 font-semibold text-sm text-foreground">
                <Moon className="h-4 w-4 text-indigo-400" />
                Dark Mode
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Deep midnight workspace built for late-night coding.
              </p>
            </button>
          </CardContent>
        </Card>
      ) : tab === "security" ? (
        <Card>
          <CardHeader>
            <CardTitle>Change Password</CardTitle>
            <CardDescription>
              Choose a strong password. Updating it revokes all other active sessions.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
              {passwordMessage ? (
                <Alert variant={passwordMessage.type}>{passwordMessage.text}</Alert>
              ) : null}
              <Input
                id="settings-current-password"
                type="password"
                label="Current password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                error={passwordErrors.currentPassword?.[0]}
                required
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  id="settings-new-password"
                  type="password"
                  label="New password"
                  autoComplete="new-password"
                  hint="At least 8 characters with letters and numbers."
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  error={passwordErrors.newPassword?.[0]}
                  required
                />
                <Input
                  id="settings-confirm-password"
                  type="password"
                  label="Confirm new password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  error={passwordErrors.confirmPassword?.[0]}
                  required
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={passwordSaving}>
                  {passwordSaving ? "Updating..." : "Update Password"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-rose-500/30">
          <CardHeader>
            <CardTitle className="text-danger">Danger Zone</CardTitle>
            <CardDescription>
              Permanently delete your account along with all uploaded projects, files, analysis
              history, documentation, and diagrams.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleDeleteAccount} className="space-y-4" noValidate>
              {deleteError ? <Alert variant="danger">{deleteError}</Alert> : null}
              <Input
                id="settings-delete-password"
                type="password"
                label="Confirm with password"
                placeholder="Enter your password to permanently delete account"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                required
              />
              <div className="flex justify-end">
                <Button type="submit" variant="danger" loading={deleting}>
                  {deleting ? "Deleting..." : "Delete Account"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
