import type { Metadata } from "next";
import Link from "next/link";
import type { RowDataPacket } from "mysql2/promise";
import {
  Activity,
  ArrowRight,
  Code2,
  Database,
  FileCode2,
  FolderGit2,
  FolderPlus,
  HardDrive,
  MoreVertical,
  Plus,
  Settings,
  Trash2,
  Upload,
} from "lucide-react";
import { requirePageUser } from "@/lib/auth/dal";
import { queryRows } from "@/lib/db/pool";
import { listRecentActivityForUser } from "@/lib/db/repositories/activity";
import { listRecentProjectsForUser } from "@/lib/db/repositories/projects";
import { getLanguageVisual } from "@/lib/ui-theme";
import { formatBytes, getDisplayLanguageLabel } from "@/lib/uploads/validator";
import { cn, formatRelativeDate } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { ProjectStatus } from "@/types/domain";

export const metadata: Metadata = {
  title: "Dashboard",
};

interface DashboardStatsRow extends RowDataPacket {
  total_projects: number | string;
  total_files: number | string;
  total_bytes: number | string | null;
  total_lines: number | string | null;
}

const statusBadgeVariant: Record<
  ProjectStatus,
  "neutral" | "info" | "warning" | "success" | "danger"
> = {
  empty: "neutral",
  uploaded: "success",
  analyzing: "warning",
  documented: "success",
  error: "danger",
};

const statusLabel: Record<ProjectStatus, string> = {
  empty: "Ready",
  uploaded: "Active",
  analyzing: "Analyzing",
  documented: "Documented",
  error: "Error",
};

async function getDashboardStats(userId: number) {
  const rows = await queryRows<DashboardStatsRow>(
    `SELECT
       (SELECT COUNT(*) FROM projects WHERE user_id = ?) AS total_projects,
       COUNT(sf.id) AS total_files,
       COALESCE(SUM(sf.size_bytes), 0) AS total_bytes,
       COALESCE(SUM(sf.line_count), 0) AS total_lines
     FROM projects p
     LEFT JOIN source_files sf ON sf.project_id = p.id
     WHERE p.user_id = ?`,
    [userId, userId]
  );

  return {
    totalProjects: Number(rows[0]?.total_projects ?? 0),
    totalFiles: Number(rows[0]?.total_files ?? 0),
    totalBytes: Number(rows[0]?.total_bytes ?? 0),
    totalLines: Number(rows[0]?.total_lines ?? 0),
  };
}

function getActivityVisual(action: string) {
  if (action.includes("deleted")) {
    return {
      icon: Trash2,
      wrap: "bg-rose-500/12 text-rose-600 dark:text-rose-400",
    };
  }
  if (action.includes("uploaded")) {
    return {
      icon: Upload,
      wrap: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
    };
  }
  if (action.includes("updated")) {
    return {
      icon: Settings,
      wrap: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
    };
  }
  if (action.includes("created")) {
    return {
      icon: FolderPlus,
      wrap: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
    };
  }
  return {
    icon: Activity,
    wrap: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
  };
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [user, params] = await Promise.all([requirePageUser(), searchParams]);
  const adminDenied = params.error === "admin_required";
  const [stats, recentProjects, activities] = await Promise.all([
    getDashboardStats(user.id),
    listRecentProjectsForUser(user.id, 5),
    listRecentActivityForUser(user.id, 6),
  ]);

  const kpis = [
    {
      label: "Total Projects",
      value: String(stats.totalProjects),
      icon: FolderGit2,
      iconClass: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400",
      sub: "Active workspaces",
    },
    {
      label: "Source Files",
      value: String(stats.totalFiles),
      icon: FileCode2,
      iconClass: "bg-sky-500/12 text-sky-600 dark:text-sky-400",
      sub: "Stored in MySQL",
    },
    {
      label: "Total Size",
      value: formatBytes(stats.totalBytes),
      icon: Database,
      iconClass: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
      sub: "UTF-8 source text",
    },
    {
      label: "Lines of Code",
      value: stats.totalLines.toLocaleString(),
      icon: HardDrive,
      iconClass: "bg-amber-500/12 text-amber-600 dark:text-amber-400",
      sub: "Across all projects",
    },
  ];

  const firstProjectHref =
    recentProjects.length > 0 ? `/projects/${recentProjects[0].publicId}` : "/projects";

  return (
    <div className="space-y-7">
      {adminDenied ? (
        <Alert variant="warning" title="Administrator access required">
          That page is restricted to administrator accounts. You have been redirected to your workspace dashboard.
        </Alert>
      ) : null}
      {/* Greeting row */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight text-foreground">
            Welcome back, {user.name.split(" ")[0]}!
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Turn your legacy code into clear, structured documentation.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/projects?new=1"
            className="btn-gradient inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-white transition-all"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Project</span>
          </Link>
          <Link
            href={firstProjectHref}
            className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-border-strong bg-surface px-4 text-sm font-medium text-foreground hover:bg-surface-muted transition-colors"
          >
            <Upload className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
            <span>Upload Code</span>
          </Link>
        </div>
      </div>

      {/* 4 Real KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="hover:border-border-strong transition-colors">
              <CardContent className="p-5">
                <div
                  className={cn(
                    "flex h-11 w-11 items-center justify-center rounded-xl mb-4",
                    item.iconClass
                  )}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="flex items-end justify-between gap-2">
                  <div>
                    <p className="text-2xl sm:text-3xl font-bold tabular-nums tracking-tight text-foreground">
                      {item.value}
                    </p>
                    <p className="mt-1 text-xs font-medium text-muted-foreground">
                      {item.label}
                    </p>
                  </div>
                  <span className="text-[11px] font-medium text-muted-foreground/80">
                    {item.sub}
                  </span>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Recent Projects + Recent Activity */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>Recent Projects</CardTitle>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline shrink-0"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            {recentProjects.length === 0 ? (
              <EmptyState
                icon={<FolderGit2 className="h-5 w-5" aria-hidden="true" />}
                title="No projects yet"
                description="Create your first project to upload legacy source code files, folders, or ZIP archives."
                action={
                  <Link
                    href="/projects?new=1"
                    className="btn-gradient inline-flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-medium text-white"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    New Project
                  </Link>
                }
              />
            ) : (
              <ul className="divide-y divide-border">
                {recentProjects.map((project) => {
                  const visual = getLanguageVisual(project.primaryLanguage);
                  return (
                    <li key={project.publicId} className="py-2.5 first:pt-0 last:pb-0">
                      <Link
                        href={`/projects/${project.publicId}`}
                        className="flex items-center justify-between gap-4 rounded-xl px-2.5 py-2 -mx-2 hover:bg-surface-muted transition-colors group"
                      >
                        <div className="flex items-center gap-3.5 min-w-0">
                          <div
                            className={cn(
                              "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                              visual.iconBg,
                              visual.iconColor
                            )}
                          >
                            <Code2 className="h-5 w-5" aria-hidden="true" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-foreground group-hover:text-accent transition-colors">
                              {project.name}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground">
                              {getDisplayLanguageLabel(project.primaryLanguage)} •{" "}
                              {project.fileCount} file{project.fileCount === 1 ? "" : "s"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <Badge variant={statusBadgeVariant[project.status]}>
                            {statusLabel[project.status]}
                          </Badge>
                          <span className="hidden sm:inline text-xs text-muted-foreground w-16 text-right">
                            {formatRelativeDate(project.updatedAt)}
                          </span>
                          <MoreVertical className="h-4 w-4 text-muted-foreground/60 hidden sm:block" />
                        </div>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="flex flex-row items-center justify-between gap-4">
            <CardTitle>Recent Activity</CardTitle>
            <Link
              href="/projects"
              className="inline-flex items-center gap-1 text-xs font-semibold text-accent hover:underline shrink-0"
            >
              Projects
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            {activities.length === 0 ? (
              <EmptyState
                icon={<Activity className="h-5 w-5" aria-hidden="true" />}
                title="No activity yet"
                description="Project and file actions will appear here automatically."
                className="py-8"
              />
            ) : (
              <ul className="space-y-3.5">
                {activities.map((item) => {
                  const visual = getActivityVisual(item.action);
                  const Icon = visual.icon;
                  return (
                    <li key={item.id} className="flex items-start gap-3">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl mt-0.5",
                          visual.wrap
                        )}
                      >
                        <Icon className="h-4 w-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-medium text-foreground leading-snug">
                          {item.description}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted-foreground">
                          {formatRelativeDate(item.createdAt)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
