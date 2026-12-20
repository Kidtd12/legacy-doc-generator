import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, History, Play } from "lucide-react";
import { requirePageUser } from "@/lib/auth/dal";
import { listAnalysisSessionsForUser } from "@/lib/db/repositories/analysis";
import { formatRelativeDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import type { AnalysisSessionStatus } from "@/types/analysis";

export const metadata: Metadata = {
  title: "Analysis History",
};

const statusVariant: Record<
  AnalysisSessionStatus,
  "neutral" | "info" | "warning" | "success" | "danger"
> = {
  queued: "neutral",
  running: "info",
  completed: "success",
  partial: "warning",
  failed: "danger",
};

export default async function AnalysisHistoryPage() {
  const user = await requirePageUser();
  const sessions = await listAnalysisSessionsForUser(user.id, 50);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight">Analysis History</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Review every AST parsing session, extracted symbol counts, and diagnostics stored in MySQL.
          </p>
        </div>
        <Link
          href="/projects"
          className="btn-gradient inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-white"
        >
          <Play className="h-4 w-4" aria-hidden="true" />
          Open a Project to Analyze
        </Link>
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          icon={<History className="h-6 w-6 text-accent" aria-hidden="true" />}
          title="No analysis sessions yet"
          description="Open any project with uploaded JavaScript or TypeScript files and click Analyze Project to record your first AST analysis run."
          action={
            <Link
              href="/projects"
              className="btn-gradient inline-flex h-9 items-center gap-2 rounded-xl px-4 text-xs font-medium text-white"
            >
              Go to My Projects
            </Link>
          }
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Project</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Files Parsed</th>
                  <th className="px-4 py-3.5">Functions / Classes</th>
                  <th className="px-4 py-3.5">Deps / APIs</th>
                  <th className="px-4 py-3.5">Run Time</th>
                  <th className="px-5 py-3.5 text-right">View</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sessions.map((s) => (
                  <tr key={s.publicId} className="hover:bg-surface-muted/40 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-foreground">{s.projectName}</td>
                    <td className="px-4 py-3.5">
                      <Badge variant={statusVariant[s.status]}>{s.status}</Badge>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-muted-foreground">
                      {s.analyzedFiles} / {s.totalFiles}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-muted-foreground">
                      {s.metrics.functionsCount + s.metrics.methodsCount} / {s.metrics.classesCount}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-muted-foreground">
                      {s.metrics.dependenciesCount} / {s.metrics.apiEndpointsCount}
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                      {formatRelativeDate(s.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/projects/${s.projectPublicId}?tab=analysis`}
                        className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                      >
                        Results
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
