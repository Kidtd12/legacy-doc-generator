import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { listRecentActivityForUser } from "@/lib/db/repositories/activity";
import { listAdminAuditLogs } from "@/lib/db/repositories/admin";
import { toApiErrorResponse } from "@/lib/errors";

export interface NotificationFeedItem {
  id: string;
  title: string;
  description: string;
  kind: "project" | "upload" | "analysis" | "documentation" | "export" | "admin" | "account";
  href: string | null;
  createdAt: string;
}

function classifyAction(action: string): NotificationFeedItem["kind"] {
  if (action.includes("export")) return "export";
  if (action.includes("doc")) return "documentation";
  if (action.includes("analy")) return "analysis";
  if (action.includes("upload") || action.includes("file")) return "upload";
  if (action.includes("project")) return "project";
  if (action.includes("account") || action.includes("password")) return "account";
  return "project";
}

function titleForAction(action: string): string {
  const map: Record<string, string> = {
    project_created: "Project created",
    project_updated: "Project updated",
    project_deleted: "Project deleted",
    files_uploaded: "Files uploaded",
    file_deleted: "File deleted",
    analysis_completed: "Analysis completed",
    analysis_partial: "Analysis completed with warnings",
    analysis_failed: "Analysis failed",
    documentation_generated: "Documentation generated",
    documentation_exported: "Documentation exported",
    account_created: "Account created",
  };
  return map[action] ?? action.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase());
}

export async function GET(request: Request) {
  try {
    const session = await requireApiSession();
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") === "admin" ? "admin" : "user";

    if (scope === "admin" && session.user.role === "admin") {
      const logs = await listAdminAuditLogs({ page: 1, pageSize: 15 });
      const items: NotificationFeedItem[] = logs.items.map((log) => ({
        id: `audit-${log.id}`,
        title: log.action.replaceAll("_", " ").replace(/^\w/, (c) => c.toUpperCase()),
        description: `${log.adminEmail} → ${log.targetLabel || log.targetId || log.targetType}`,
        kind: "admin",
        href: "/admin/audit-logs",
        createdAt: log.createdAt,
      }));
      return NextResponse.json({ items });
    }

    const activity = await listRecentActivityForUser(session.user.id, 15);
    const items: NotificationFeedItem[] = activity.map((entry) => ({
      id: `act-${entry.id}`,
      title: titleForAction(entry.action),
      description: entry.description,
      kind: classifyAction(entry.action),
      href: entry.projectPublicId ? `/projects/${entry.projectPublicId}` : "/dashboard",
      createdAt: entry.createdAt,
    }));

    return NextResponse.json({ items });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
