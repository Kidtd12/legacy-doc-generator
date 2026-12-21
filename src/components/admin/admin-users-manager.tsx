"use client";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from "lucide-react";
import { useCallback, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { formatRelativeDate } from "@/lib/utils";
import type { AdminUserDetail, AdminUserItem, PaginatedResult } from "@/types/admin";
import type { ApiErrorPayload, UserRole } from "@/types/domain";

export function AdminUsersManager({
  initialData,
  currentAdminId,
}: {
  initialData: PaginatedResult<AdminUserItem>;
  currentAdminId: number;
}) {
  const [data, setData] = useState(initialData);
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"all" | UserRole>("all");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [detailUser, setDetailUser] = useState<AdminUserDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deletingUser, setDeletingUser] = useState<AdminUserItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchUsers = useCallback(
    async (opts: { q?: string; role?: string; status?: string; page?: number }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        const nextQ = (opts.q ?? q).trim();
        if (nextQ) params.set("q", nextQ);
        params.set("role", opts.role ?? role);
        params.set("status", opts.status ?? status);
        params.set("page", String(opts.page ?? 1));
        params.set("pageSize", String(data.pageSize));

        const res = await fetch(`/api/admin/users?${params.toString()}`, { cache: "no-store" });
        const json = (await res.json().catch(() => null)) as
          | (PaginatedResult<AdminUserItem> & Partial<ApiErrorPayload>)
          | null;

        if (!res.ok || !json?.items) {
          setError(json?.error?.message ?? "Failed to load users.");
          return;
        }
        setData(json);
      } catch {
        setError("Network error while loading users.");
      } finally {
        setLoading(false);
      }
    },
    [q, role, status, data.pageSize]
  );

  async function handleViewDetails(user: AdminUserItem) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetailUser(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as
        | ({ user?: AdminUserDetail } & Partial<ApiErrorPayload>)
        | null;
      if (!res.ok || !json?.user) {
        setError(json?.error?.message ?? "Unable to load user details.");
        setDetailOpen(false);
        return;
      }
      setDetailUser(json.user);
    } catch {
      setError("Network error while loading user details.");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleUpdateUser(
    user: AdminUserItem,
    patch: { role?: UserRole; isActive?: boolean }
  ) {
    setBusyId(user.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = (await res.json().catch(() => null)) as
        | ({ user?: AdminUserItem } & Partial<ApiErrorPayload>)
        | null;
      if (!res.ok || !json?.user) {
        setError(json?.error?.message ?? "Unable to update user.");
        return;
      }
      setFeedback(`Updated account for ${user.email}.`);
      setData((prev) => ({
        ...prev,
        items: prev.items.map((item) => (item.id === user.id ? json.user! : item)),
      }));
    } catch {
      setError("Network error while updating user.");
    } finally {
      setBusyId(null);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingUser) return;
    setDeleting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/users/${deletingUser.id}`, { method: "DELETE" });
      const json = (await res.json().catch(() => null)) as ApiErrorPayload | null;
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to delete user.");
        return;
      }
      setFeedback(`Deleted user account ${deletingUser.email}.`);
      setDeletingUser(null);
      await fetchUsers({ page: data.page });
    } catch {
      setError("Network error while deleting user.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">User Management</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Search accounts, adjust RBAC roles, activate/deactivate access, and safely remove users. The last active administrator cannot be demoted, deactivated, or deleted.
        </p>
      </div>

      {error ? (
        <Alert variant="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      ) : null}
      {feedback ? (
        <Alert variant="success" onDismiss={() => setFeedback(null)}>
          {feedback}
        </Alert>
      ) : null}

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchUsers({ page: 1 });
            }}
            className="relative flex-1"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by name or email..."
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </form>

          <select
            value={role}
            onChange={(e) => {
              const next = e.target.value as "all" | UserRole;
              setRole(next);
              void fetchUsers({ role: next, page: 1 });
            }}
            aria-label="Filter by role"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Roles</option>
            <option value="admin">Admins</option>
            <option value="user">Users</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              const next = e.target.value as "all" | "active" | "inactive";
              setStatus(next);
              void fetchUsers({ status: next, page: 1 });
            }}
            aria-label="Filter by status"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>

          <Button size="sm" onClick={() => void fetchUsers({ page: 1 })} loading={loading}>
            Search
          </Button>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">User</th>
                  <th className="px-4 py-3 font-semibold">Role</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Projects</th>
                  <th className="px-4 py-3 font-semibold">Last Login</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-muted-foreground">
                      No matching users found.
                    </td>
                  </tr>
                ) : (
                  data.items.map((u) => {
                    const isSelf = u.id === currentAdminId;
                    const isBusy = busyId === u.id;
                    return (
                      <tr key={u.id} className="hover:bg-surface-muted/40">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">
                            {u.name} {isSelf ? <span className="text-[10px] text-accent">(You)</span> : null}
                          </div>
                          <div className="text-muted-foreground">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={u.role === "admin" ? "info" : "neutral"}>
                            {u.role === "admin" ? <ShieldCheck className="h-3 w-3 mr-1" /> : null}
                            {u.role}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={u.isActive ? "success" : "danger"}>
                            {u.isActive ? "Active" : "Inactive"}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 font-mono text-muted-foreground">
                          {u.projectCount} proj • {u.fileCount} files
                        </td>
                        <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                          {u.lastLoginAt ? formatRelativeDate(u.lastLoginAt) : "Never"}
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleViewDetails(u)}
                              title="View user details"
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() =>
                                void handleUpdateUser(u, {
                                  role: u.role === "admin" ? "user" : "admin",
                                })
                              }
                              title={u.role === "admin" ? "Demote to user" : "Promote to admin"}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-border bg-background px-2 text-[11px] font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
                            >
                              {u.role === "admin" ? (
                                <>
                                  <ShieldAlert className="h-3 w-3 text-amber-500" /> Demote
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="h-3 w-3 text-accent" /> Promote
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || isSelf}
                              onClick={() => void handleUpdateUser(u, { isActive: !u.isActive })}
                              title={
                                isSelf
                                  ? "Cannot deactivate your own account"
                                  : u.isActive
                                    ? "Deactivate account"
                                    : "Activate account"
                              }
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
                            >
                              {u.isActive ? (
                                <UserX className="h-3.5 w-3.5 text-amber-500" />
                              ) : (
                                <UserCheck className="h-3.5 w-3.5 text-emerald-500" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || isSelf}
                              onClick={() => setDeletingUser(u)}
                              title={isSelf ? "Cannot delete yourself" : "Delete user"}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-danger hover:border-rose-500/40 disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {data.items.length} of {data.total} users (page {data.page} of {data.totalPages})
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={data.page <= 1 || loading}
            onClick={() => void fetchUsers({ page: data.page - 1 })}
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.page >= data.totalPages || loading}
            onClick={() => void fetchUsers({ page: data.page + 1 })}
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* User Details Modal */}
      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detailUser ? detailUser.name : "User Details"}
        description={detailUser?.email}
      >
        {detailLoading ? (
          <p className="text-xs text-muted-foreground py-6 text-center">Loading user details...</p>
        ) : detailUser ? (
          <div className="space-y-4 text-xs">
            <div className="flex items-center gap-2">
              <Badge variant={detailUser.role === "admin" ? "info" : "neutral"}>
                {detailUser.role}
              </Badge>
              <Badge variant={detailUser.isActive ? "success" : "danger"}>
                {detailUser.isActive ? "Active" : "Inactive"}
              </Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Projects</span>
                <span className="text-base font-bold">{detailUser.projectCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Source Files</span>
                <span className="text-base font-bold">{detailUser.fileCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Analyses</span>
                <span className="text-base font-bold">{detailUser.analysisCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Doc Runs</span>
                <span className="text-base font-bold">{detailUser.docRunCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Exports</span>
                <span className="text-base font-bold">{detailUser.exportCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Active Sessions</span>
                <span className="text-base font-bold">{detailUser.activeSessionCount}</span>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-2">Recent Projects</h3>
              {detailUser.recentProjects.length === 0 ? (
                <p className="text-muted-foreground">No projects created yet.</p>
              ) : (
                <ul className="divide-y divide-border/70 rounded-xl border border-border">
                  {detailUser.recentProjects.map((p) => (
                    <li key={p.publicId} className="flex items-center justify-between px-3 py-2">
                      <div>
                        <span className="font-medium text-foreground">{p.name}</span>
                        <span className="ml-2 text-muted-foreground">{p.primaryLanguage}</span>
                      </div>
                      <span className="font-mono text-muted-foreground">{p.fileCount} files</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingUser)}
        onClose={() => setDeletingUser(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete User Account"
        description={
          deletingUser
            ? `Permanently delete "${deletingUser.email}" and all associated projects, source files, analyses, documentation, and exports? This action is audited and cannot be undone.`
            : ""
        }
        confirmLabel="Delete Account"
      />
    </div>
  );
}
