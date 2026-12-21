"use client";

import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useCallback, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatRelativeDate } from "@/lib/utils";
import type { AdminAuditLogItem, PaginatedResult } from "@/types/admin";
import type { ApiErrorPayload } from "@/types/domain";

const ACTION_OPTIONS = [
  { value: "all", label: "All Actions" },
  { value: "admin_bootstrapped", label: "Admin Bootstrapped" },
  { value: "user_role_changed", label: "User Role Changed" },
  { value: "user_activated", label: "User Activated" },
  { value: "user_deactivated", label: "User Deactivated" },
  { value: "user_deleted", label: "User Deleted" },
  { value: "project_deleted", label: "Project Deleted" },
];

export function AdminAuditLogsView({
  initialData,
}: {
  initialData: PaginatedResult<AdminAuditLogItem>;
}) {
  const [data, setData] = useState(initialData);
  const [q, setQ] = useState("");
  const [action, setAction] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchLogs = useCallback(
    async (opts: { q?: string; action?: string; page?: number }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        const nextQ = (opts.q ?? q).trim();
        if (nextQ) params.set("q", nextQ);
        params.set("action", opts.action ?? action);
        params.set("page", String(opts.page ?? 1));
        params.set("pageSize", String(data.pageSize));

        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
          cache: "no-store",
        });
        const json = (await res.json().catch(() => null)) as
          | (PaginatedResult<AdminAuditLogItem> & Partial<ApiErrorPayload>)
          | null;
        if (!res.ok || !json?.items) {
          setError(json?.error?.message ?? "Failed to load audit logs.");
          return;
        }
        setData(json);
      } catch {
        setError("Network error while loading audit logs.");
      } finally {
        setLoading(false);
      }
    },
    [q, action, data.pageSize]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Admin Audit Logs</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Immutable trail of administrative actions including role changes, activations, deactivations, and deletions.
        </p>
      </div>

      {error ? <Alert variant="danger">{error}</Alert> : null}

      <Card>
        <CardContent className="p-4 flex flex-col md:flex-row gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchLogs({ page: 1 });
            }}
            className="relative flex-1"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by admin email, target, or action..."
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </form>

          <select
            value={action}
            onChange={(e) => {
              setAction(e.target.value);
              void fetchLogs({ action: e.target.value, page: 1 });
            }}
            aria-label="Filter by action"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
          >
            {ACTION_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Button size="sm" onClick={() => void fetchLogs({ page: 1 })} loading={loading}>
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
                  <th className="px-4 py-3 font-semibold">Action</th>
                  <th className="px-4 py-3 font-semibold">Administrator</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Details</th>
                  <th className="px-4 py-3 font-semibold text-right">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.items.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-muted-foreground">
                      No audit log entries found.
                    </td>
                  </tr>
                ) : (
                  data.items.map((log) => (
                    <tr key={log.id} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <Badge
                          variant={
                            log.action.includes("deleted") || log.action.includes("deactivated")
                              ? "danger"
                              : log.action.includes("role")
                                ? "warning"
                                : "info"
                          }
                        >
                          {log.action.replaceAll("_", " ")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-foreground font-medium">
                        {log.adminEmail}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        <span className="font-medium text-foreground">
                          {log.targetLabel || log.targetId || "—"}
                        </span>{" "}
                        <span className="text-[10px] uppercase">({log.targetType})</span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-muted-foreground max-w-xs truncate">
                        {Object.keys(log.metadata).length > 0
                          ? JSON.stringify(log.metadata)
                          : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(log.createdAt)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Showing {data.items.length} of {data.total} entries (page {data.page} of {data.totalPages})
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={data.page <= 1 || loading}
            onClick={() => void fetchLogs({ page: data.page - 1 })}
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.page >= data.totalPages || loading}
            onClick={() => void fetchLogs({ page: data.page + 1 })}
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}
