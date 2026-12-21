"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  ArrowLeft,
  ChevronRight,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  ScrollText,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn, getInitials } from "@/lib/utils";
import type { PublicUser } from "@/types/domain";

const adminNavItems = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/users", label: "Users", icon: Users },
  { href: "/admin/projects", label: "Projects", icon: FolderGit2 },
  { href: "/admin/monitoring", label: "Monitoring", icon: Activity },
  { href: "/admin/audit-logs", label: "Audit Logs", icon: ScrollText },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getIsDark() {
  return document.documentElement.classList.contains("dark");
}

function buildAdminTitle(pathname: string): string {
  if (pathname.startsWith("/admin/users")) return "User Management";
  if (pathname.startsWith("/admin/projects")) return "Project Management";
  if (pathname.startsWith("/admin/monitoring")) return "System Monitoring";
  if (pathname.startsWith("/admin/audit-logs")) return "Admin Audit Logs";
  if (pathname.startsWith("/admin/settings")) return "Admin Settings";
  return "Admin Dashboard";
}

export function AdminShell({
  user,
  children,
}: {
  user: PublicUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const isDark = useSyncExternalStore(subscribeTheme, getIsDark, () => false);

  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutsideClick);
    return () => document.removeEventListener("mousedown", handleOutsideClick);
  }, []);

  function toggleTheme() {
    const nextDark = !document.documentElement.classList.contains("dark");
    document.documentElement.classList.toggle("dark", nextDark);
    try {
      localStorage.setItem("ldg-theme", nextDark ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--sidebar-border)] shrink-0">
        <BrandLogo href="/admin" inverted />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface)] hover:text-white"
          aria-label="Close admin menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="px-4 pt-4 pb-1">
        <div className="flex items-center gap-2 rounded-xl border border-indigo-400/25 bg-indigo-500/15 px-3 py-1.5 text-[11px] font-semibold text-indigo-200">
          <ShieldCheck className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
          <span>Administrator Console</span>
        </div>
      </div>

      <nav aria-label="Admin navigation" className="flex-1 space-y-1.5 px-3 py-4 overflow-y-auto">
        {adminNavItems.map((item) => {
          const isActive =
            item.href === "/admin"
              ? pathname === "/admin"
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                isActive
                  ? "nav-active-pill text-white"
                  : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface)] hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <div className="pt-4 mt-4 border-t border-[var(--sidebar-border)]">
          <Link
            href="/dashboard"
            onClick={() => setMobileOpen(false)}
            className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-xs font-medium text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface)] hover:text-white transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>User Workspace</span>
          </Link>
        </div>
      </nav>

      <div className="border-t border-[var(--sidebar-border)] p-3 space-y-2 shrink-0">
        <button
          type="button"
          onClick={toggleTheme}
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface)] hover:text-white transition-colors cursor-pointer"
        >
          {isDark ? (
            <>
              <Moon className="h-4 w-4 text-indigo-300" aria-hidden="true" />
              <span>Dark</span>
            </>
          ) : (
            <>
              <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <span>Light</span>
            </>
          )}
        </button>

        <Link
          href="/admin/settings"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 rounded-xl bg-[var(--sidebar-surface)]/80 hover:bg-[var(--sidebar-surface)] px-3 py-2.5 transition-colors group"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-xs font-bold text-white shadow-sm">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="truncate text-[10px] text-indigo-300 uppercase tracking-wider font-semibold">
              Admin
            </p>
          </div>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--sidebar-muted)] group-hover:text-white" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col sticky top-0 h-screen shadow-[4px_0_24px_rgba(20,24,48,0.12)] z-20">
        {sidebarContent}
      </aside>

      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-64 shadow-2xl">{sidebarContent}</aside>
        </div>
      ) : null}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 sm:px-7 backdrop-blur shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-border p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
              aria-label="Open admin menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-muted-foreground hidden sm:inline">Admin</span>
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground hidden sm:inline" />
              <span className="truncate font-semibold text-foreground">
                {buildAdminTitle(pathname)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell userId={user.id} scope="admin" />
            <ThemeToggle />
            <div ref={profileRef} className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((open) => !open)}
                className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-[#2d3461] to-[#6366f1] text-xs font-bold text-white shadow-sm ring-2 ring-surface hover:ring-accent/30 transition-all cursor-pointer"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                title={user.name}
              >
                {getInitials(user.name)}
              </button>

              {profileOpen ? (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl border border-border bg-surface shadow-xl py-1.5 z-50"
                >
                  <div className="px-3.5 py-2.5 border-b border-border">
                    <p className="truncate text-xs font-semibold text-foreground">{user.name}</p>
                    <p className="truncate text-[11px] text-muted-foreground">{user.email}</p>
                  </div>
                  <Link
                    href="/dashboard"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 text-muted-foreground" />
                    User Workspace
                  </Link>
                  <Link
                    href="/admin/settings"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted"
                  >
                    <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                    Admin Settings
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="flex w-full items-center gap-2 px-3.5 py-2 text-xs font-medium text-danger hover:bg-rose-500/10 cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    {loggingOut ? "Signing out..." : "Sign out"}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="flex-1 w-full p-4 sm:p-6 lg:p-8 max-w-[1440px] mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
