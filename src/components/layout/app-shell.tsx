"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Archive,
  ChevronRight,
  FileText,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { cn, getInitials } from "@/lib/utils";
import type { PublicUser } from "@/types/domain";

const navItems = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, soon: false },
  { href: "/projects", label: "My Projects", icon: FolderGit2, soon: false },
  { href: "/documentation", label: "Documentation", icon: FileText, soon: false },
  { href: "/analysis-history", label: "Analysis History", icon: History, soon: false },
  { href: "/exports", label: "Exports", icon: Archive, soon: false },
  { href: "/settings", label: "Settings", icon: Settings, soon: false },
];

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function getIsDark() {
  return document.documentElement.classList.contains("dark");
}

function buildBreadcrumbs(pathname: string): Array<{ label: string; href: string }> {
  if (pathname === "/dashboard") return [{ label: "Dashboard", href: "/dashboard" }];
  if (pathname.startsWith("/projects")) {
    const crumbs = [{ label: "My Projects", href: "/projects" }];
    const parts = pathname.split("/").filter(Boolean);
    if (parts.length >= 2) {
      crumbs.push({ label: "Workspace", href: `/projects/${parts[1]}` });
    }
    return crumbs;
  }
  if (pathname.startsWith("/documentation")) {
    return [{ label: "Documentation", href: "/documentation" }];
  }
  if (pathname.startsWith("/analysis-history")) {
    return [{ label: "Analysis History", href: "/analysis-history" }];
  }
  if (pathname.startsWith("/exports")) {
    return [{ label: "Exports", href: "/exports" }];
  }
  if (pathname.startsWith("/settings")) {
    return [{ label: "Settings", href: "/settings" }];
  }
  return [{ label: "Dashboard", href: "/dashboard" }];
}

export function AppShell({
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
  const [quickSearch, setQuickSearch] = useState("");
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
      // ignore storage restrictions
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

  function handleQuickSearch(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = quickSearch.trim();
    router.push(trimmed ? `/projects?q=${encodeURIComponent(trimmed)}` : "/projects");
  }

  const breadcrumbs = buildBreadcrumbs(pathname);
  const isWorkspaceRoute = /^\/projects\/[^/]+$/.test(pathname);

  const sidebarContent = (
    <div className="flex h-full flex-col bg-[var(--sidebar-bg)] text-[var(--sidebar-text)]">
      <div className="flex h-16 items-center justify-between px-5 border-b border-[var(--sidebar-border)] shrink-0">
        <BrandLogo href="/dashboard" inverted />
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-lg p-1.5 text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface)] hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav aria-label="Primary" className="flex-1 space-y-1.5 px-3 py-5 overflow-y-auto">
        {navItems.map((item) => {
          const isActive =
            pathname === item.href ||
            (item.href !== "/dashboard" && pathname.startsWith(`${item.href}/`));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all",
                isActive
                  ? "nav-active-pill text-white"
                  : "text-[var(--sidebar-muted)] hover:bg-[var(--sidebar-surface)] hover:text-white"
              )}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.soon ? (
                <span className="rounded-md bg-white/10 px-1.5 py-0.5 text-[9px] font-medium leading-tight text-indigo-200 whitespace-nowrap">
                  Soon
                </span>
              ) : null}
            </Link>
          );
        })}

        {user.role === "admin" ? (
          <div className="pt-4 mt-4 border-t border-[var(--sidebar-border)]">
            <Link
              href="/admin"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-indigo-200 hover:bg-indigo-500/20 hover:text-white transition-colors"
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-indigo-300" aria-hidden="true" />
              <span className="truncate">Admin Console</span>
            </Link>
          </div>
        ) : null}
      </nav>

      {/* Bottom Theme & User area matching reference */}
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
          href="/settings"
          onClick={() => setMobileOpen(false)}
          className="flex items-center gap-2.5 rounded-xl bg-[var(--sidebar-surface)]/80 hover:bg-[var(--sidebar-surface)] px-3 py-2.5 transition-colors group"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-indigo-400 to-violet-500 text-xs font-bold text-white shadow-sm">
            {getInitials(user.name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{user.name}</p>
            <p className="truncate text-[10px] text-[var(--sidebar-muted)]">Developer</p>
          </div>
          <ChevronRight className="h-3.5 w-3.5 text-[var(--sidebar-muted)] group-hover:text-white" />
        </Link>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Persistent navy desktop sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col sticky top-0 h-screen no-print shadow-[4px_0_24px_rgba(20,24,48,0.12)] z-20">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden no-print">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-64 shadow-2xl">{sidebarContent}</aside>
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Global crisp header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-surface/95 px-4 sm:px-7 backdrop-blur no-print shrink-0">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-lg border border-border p-2 text-muted-foreground hover:bg-surface-muted hover:text-foreground"
              aria-label="Open navigation menu"
            >
              <Menu className="h-4 w-4" />
            </button>

            {isWorkspaceRoute ? (
              <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-sm min-w-0">
                {breadcrumbs.map((crumb, idx) => (
                  <span key={crumb.href} className="flex items-center gap-1.5 min-w-0">
                    {idx > 0 ? (
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    ) : null}
                    {idx === breadcrumbs.length - 1 ? (
                      <span className="truncate font-semibold text-foreground">{crumb.label}</span>
                    ) : (
                      <Link
                        href={crumb.href}
                        className="truncate text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {crumb.label}
                      </Link>
                    )}
                  </span>
                ))}
              </nav>
            ) : (
              <form onSubmit={handleQuickSearch} className="relative w-full max-w-md hidden sm:block">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={quickSearch}
                  onChange={(e) => setQuickSearch(e.target.value)}
                  placeholder="Search projects..."
                  aria-label="Quick search projects"
                  className="h-10 w-full rounded-xl border border-border bg-background pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent focus:border-accent transition-shadow"
                />
              </form>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <NotificationBell userId={user.id} scope="user" />

            <ThemeToggle />

            {/* Profile menu */}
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
                    href="/settings"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted"
                  >
                    <Settings className="h-3.5 w-3.5 text-muted-foreground" />
                    Account Settings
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

        <main
          className={cn(
            "flex-1 w-full",
            isWorkspaceRoute
              ? "flex flex-col min-h-0"
              : "p-4 sm:p-6 lg:p-8 max-w-[1400px] mx-auto"
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
}
