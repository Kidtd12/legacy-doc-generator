"use client";

import Link from "next/link";
import {
  Archive,
  Bell,
  BookOpen,
  CheckCheck,
  FolderGit2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { NotificationFeedItem } from "@/app/api/notifications/route";
import { cn, formatRelativeDate } from "@/lib/utils";

const READ_EVENT = "ldg-notifications-read";

function subscribeReadStore(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(READ_EVENT, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(READ_EVENT, callback);
  };
}

function iconForKind(kind: NotificationFeedItem["kind"]) {
  switch (kind) {
    case "upload":
      return { Icon: Upload, wrap: "bg-sky-500/12 text-sky-600 dark:text-sky-400" };
    case "analysis":
      return { Icon: Sparkles, wrap: "bg-amber-500/12 text-amber-600 dark:text-amber-400" };
    case "documentation":
      return { Icon: BookOpen, wrap: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400" };
    case "export":
      return { Icon: Archive, wrap: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" };
    case "admin":
      return { Icon: ShieldCheck, wrap: "bg-violet-500/12 text-violet-600 dark:text-violet-400" };
    case "account":
      return { Icon: User, wrap: "bg-rose-500/12 text-rose-600 dark:text-rose-400" };
    default:
      return { Icon: FolderGit2, wrap: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400" };
  }
}

export function NotificationBell({
  userId,
  scope = "user",
}: {
  userId: number;
  scope?: "user" | "admin";
}) {
  const storageKey = `ldg-notif-read-${scope}-${userId}`;
  const containerRef = useRef<HTMLDivElement>(null);

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationFeedItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lastReadAt = useSyncExternalStore(
    subscribeReadStore,
    () => {
      try {
        return localStorage.getItem(storageKey);
      } catch {
        return null;
      }
    },
    () => null
  );

  const fetchNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/notifications?scope=${scope}`, { cache: "no-store" });
      if (!res.ok) {
        setError("Could not load notifications.");
        return;
      }
      const json = (await res.json()) as { items?: NotificationFeedItem[] };
      setItems(Array.isArray(json.items) ? json.items : []);
    } catch {
      setError("Network error loading notifications.");
    } finally {
      setLoading(false);
    }
  }, [scope]);

  // Defer background badge poll slightly so initial page navigation gets priority on remote DB pools
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/notifications?scope=${scope}`, { cache: "no-store" })
        .then(async (res) => {
          if (cancelled || !res.ok) return;
          const json = (await res.json()) as { items?: NotificationFeedItem[] };
          if (!cancelled) {
            setItems(Array.isArray(json.items) ? json.items : []);
          }
        })
        .catch(() => {
          // Silent on initial badge poll; errors show clearly when user opens popover
        });
    }, 900);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [scope]);

  // Close on outside click or Escape key
  useEffect(() => {
    if (!open) return;
    function onMouseDown(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const unreadCount = items.filter((item) => {
    if (!lastReadAt) return true;
    return new Date(item.createdAt).getTime() > new Date(lastReadAt).getTime();
  }).length;

  function handleMarkAllRead() {
    const newest = items[0]?.createdAt ?? new Date().toISOString();
    try {
      localStorage.setItem(storageKey, newest);
      window.dispatchEvent(new Event(READ_EVENT));
    } catch {
      // ignore storage errors
    }
  }

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      void fetchNotifications();
    }
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        title="Notifications"
        aria-label={unreadCount > 0 ? `Notifications (${unreadCount} unread)` : "Notifications"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground transition-colors cursor-pointer",
          open && "bg-surface-muted text-foreground ring-2 ring-accent/25"
        )}
      >
        <Bell className="h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span
            aria-hidden="true"
            className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white shadow-sm"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        ) : null}
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="Notifications"
          className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl border border-border bg-surface shadow-2xl overflow-hidden z-50"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-foreground">
                {scope === "admin" ? "Admin Activity" : "Notifications"}
              </h3>
              {unreadCount > 0 ? (
                <span className="rounded-full bg-danger/12 px-2 py-0.5 text-[10px] font-semibold text-danger">
                  {unreadCount} new
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void fetchNotifications()}
                disabled={loading}
                title="Refresh notifications"
                aria-label="Refresh notifications"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
              </button>
              {unreadCount > 0 ? (
                <button
                  type="button"
                  onClick={handleMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-accent hover:bg-accent-soft cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark read
                </button>
              ) : null}
            </div>
          </div>

          <div className="max-h-96 overflow-y-auto divide-y divide-border/70">
            {error ? (
              <div className="px-4 py-6 text-center text-xs text-danger">{error}</div>
            ) : loading && items.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                Loading notifications...
              </div>
            ) : items.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <Bell className="h-6 w-6 mx-auto mb-2 text-muted-foreground/50" />
                <p className="text-xs font-medium text-foreground">You&apos;re all caught up</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  Recent project, analysis, and export events appear here.
                </p>
              </div>
            ) : (
              items.map((item) => {
                const isUnread =
                  !lastReadAt ||
                  new Date(item.createdAt).getTime() > new Date(lastReadAt).getTime();
                const { Icon, wrap } = iconForKind(item.kind);
                const content = (
                  <div
                    className={cn(
                      "flex items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-surface-muted/60",
                      isUnread && "bg-accent-soft/35"
                    )}
                  >
                    <div
                      className={cn(
                        "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl",
                        wrap
                      )}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-xs font-semibold text-foreground">
                          {item.title}
                        </p>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {formatRelativeDate(item.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                    {isUnread ? (
                      <span
                        aria-hidden="true"
                        className="mt-2 h-2 w-2 shrink-0 rounded-full bg-accent"
                      />
                    ) : null}
                  </div>
                );

                return item.href ? (
                  <Link
                    key={item.id}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="block"
                  >
                    {content}
                  </Link>
                ) : (
                  <div key={item.id}>{content}</div>
                );
              })
            )}
          </div>

          <div className="border-t border-border bg-surface-muted/40 px-4 py-2 text-center">
            <Link
              href={scope === "admin" ? "/admin/audit-logs" : "/dashboard"}
              onClick={() => setOpen(false)}
              className="text-[11px] font-semibold text-accent hover:underline"
            >
              {scope === "admin" ? "View all audit logs" : "View dashboard activity"}
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
