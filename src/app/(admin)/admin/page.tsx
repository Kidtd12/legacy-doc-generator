import type { Metadata } from "next";
import Link from "next/link";
import {
  Activity,
  Archive,
  ArrowRight,
  FileCode2,
  FileText,
  FolderGit2,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  getAdminDashboardStats,
  listAdminAuditLogs,
  listAdminUsers,
  listRecentAdminActivity,
} from "@/lib/db/repositories/admin";
import { formatBytes } from "@/lib/uploads/validator";
import { formatRelativeDate } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Admin Dashboard",
};

export default async function AdminDashboardPage() {
  const [stats, recentUsers, recentActivity, recentAuditLogs] = await Promise.all([
    getAdminDashboardStats(),
    listAdminUsers({ page: 1, pageSize: 6 }),
    listRecentAdminActivity(8),
    listAdminAuditLogs({ page: 1, pageSize: 6 }),
  ]);

  const kpis = [
    {
      label: "Total Users",
      value: stats.totalUsers.toLocaleString(),
      sub: `${stats.activeUsers} active • ${stats.inactiveUsers} inactive`,
      icon: Users,
      tint: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
    },
    {
      label: "Administrators",
      value: stats.totalAdmins.toLocaleString(),
      sub: "Privileged RBAC accounts",
      icon: ShieldCheck,
      tint: "bg-violet-500/12 text-violet-600 dark:text-violet-400",
    },
    {
      label: "Total Projects",
      value: stats.totalProjects.toLocaleString(),
      sub: `${stats.totalSourceFiles.toLocaleString()} source files`,
      icon: FolderGit2,
      tint: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    },
    {
      label: "Source Files",
      value: stats.totalSourceFiles.toLocaleString(),
      sub: `${formatBytes(stats.totalCodeBytes)} stored`,
      icon: FileCode2,
      tint: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Code Analyses",
      value: stats.totalAnalyses.toLocaleString(),
      sub: `${stats.completedAnalyses} completed • ${stats.failedAnalyses} failed`,
      icon: Sparkles,
      tint: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    },
    {
      label: "Generated Docs",
      value: stats.totalDocs.toLocaleString(),
      sub: `${stats.totalDiagrams} diagrams • ${stats.totalExports} exports`,
      icon: FileText,
      tint: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Administrator Overview
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Real-time platform metrics, user accounts, project activity, and security audit logs from MySQL.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/admin/users"
            className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-2 font-semibold text-white hover:opacity-90 transition-opacity"
          >
            <Users className="h-3.5 w-3.5" />
            Manage Users
          </Link>
          <Link
            href="/admin/monitoring"
            className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3.5 py-2 font-semibold text-foreground hover:bg-surface-muted transition-colors"
          >
            <Activity className="h-3.5 w-3.5" />
            Monitoring
          </Link>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card key={kpi.label}>
              <CardContent className="p-5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-muted-foreground">{kpi.label}</p>
                  <p className="text-3xl font-bold tabular-nums mt-1 text-foreground">
                    {kpi.value}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-1 truncate">{kpi.sub}</p>
                </div>
                <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${kpi.tint}`}>
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Lower Grids */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Registrations */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Registrations</CardTitle>
              <CardDescription>Latest developer and admin accounts</CardDescription>
            </div>
            <Link
              href="/admin/users"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              View all <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentUsers.items.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No users found.</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {recentUsers.items.map((u) => (
                  <li key={u.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-foreground truncate">{u.name}</p>
                      <p className="text-muted-foreground truncate">{u.email}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Badge variant={u.role === "admin" ? "info" : "neutral"}>{u.role}</Badge>
                      <Badge variant={u.isActive ? "success" : "danger"}>
                        {u.isActive ? "active" : "inactive"}
                      </Badge>
                      <span className="text-[11px] text-muted-foreground hidden sm:inline">
                        {formatRelativeDate(u.createdAt)}
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Recent Application Activity */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Recent Application Activity</CardTitle>
              <CardDescription>Latest user events across the platform</CardDescription>
            </div>
            <Link
              href="/admin/monitoring"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
            >
              Monitoring <ArrowRight className="h-3 w-3" />
            </Link>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground py-4">No application activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-border/70">
                {recentActivity.map((item) => (
                  <li key={item.id} className="flex items-start justify-between gap-3 py-2.5 text-xs">
                    <div className="min-w-0">
                      <p className="text-foreground font-medium truncate">{item.description}</p>
                      <p className="text-muted-foreground truncate">
                        {item.userName} ({item.userEmail})
                      </p>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">
                      {formatRelativeDate(item.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recent Admin Audit Logs */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div className="flex items-center gap-2">
            <ScrollText className="h-4 w-4 text-accent" />
            <div>
              <CardTitle>Recent Administrative Audit Logs</CardTitle>
              <CardDescription>Sensitive role, account, and project actions</CardDescription>
            </div>
          </div>
          <Link
            href="/admin/audit-logs"
            className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline"
          >
            All logs <ArrowRight className="h-3 w-3" />
          </Link>
        </CardHeader>
        <CardContent>
          {recentAuditLogs.items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
              <Archive className="h-5 w-5 mx-auto mb-2 opacity-60" />
              No administrative actions logged yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-4 font-semibold">Action</th>
                    <th className="py-2 pr-4 font-semibold">Actor</th>
                    <th className="py-2 pr-4 font-semibold">Target</th>
                    <th className="py-2 font-semibold text-right">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {recentAuditLogs.items.map((log) => (
                    <tr key={log.id}>
                      <td className="py-2.5 pr-4">
                        <Badge variant="info">{log.action.replaceAll("_", " ")}</Badge>
                      </td>
                      <td className="py-2.5 pr-4 text-muted-foreground">{log.adminEmail}</td>
                      <td className="py-2.5 pr-4 font-medium text-foreground">
                        {log.targetLabel || log.targetId || "—"}
                      </td>
                      <td className="py-2.5 text-right text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(log.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
