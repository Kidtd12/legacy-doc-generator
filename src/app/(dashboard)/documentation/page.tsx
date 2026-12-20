import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, FileText, Sparkles } from "lucide-react";
import { requirePageUser } from "@/lib/auth/dal";
import { listDocRunsForUser } from "@/lib/db/repositories/documentation";
import { formatRelativeDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export const metadata: Metadata = {
  title: "Documentation",
};

export default async function DocumentationHubPage() {
  const user = await requirePageUser();
  const runs = await listDocRunsForUser(user.id, 50);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight">Documentation</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Browse generated Markdown documentation and Mermaid diagrams across all your projects.
          </p>
        </div>
        <Link
          href="/projects"
          className="btn-gradient inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium text-white"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          Open a Project to Generate
        </Link>
      </div>

      {runs.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6 text-accent" aria-hidden="true" />}
          title="No documentation generated yet"
          description="Open an analyzed project and click Generate Documentation inside the Documentation tab to build Markdown references and Mermaid diagrams."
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
                  <th className="px-4 py-3.5">Documents</th>
                  <th className="px-4 py-3.5">Diagrams</th>
                  <th className="px-4 py-3.5">Generated</th>
                  <th className="px-5 py-3.5 text-right">Open</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {runs.map((run) => (
                  <tr key={run.publicId} className="hover:bg-surface-muted/40 transition-colors">
                    <td className="px-5 py-3.5 font-semibold text-foreground">
                      {run.projectName}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge
                        variant={
                          run.status === "completed"
                            ? "success"
                            : run.status === "partial"
                              ? "warning"
                              : "danger"
                        }
                      >
                        {run.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-muted-foreground">{run.docCount}</td>
                    <td className="px-4 py-3.5 font-mono text-muted-foreground">
                      {run.diagramCount}
                    </td>
                    <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                      {formatRelativeDate(run.createdAt)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <Link
                        href={`/projects/${run.projectPublicId}?tab=documentation`}
                        className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                      >
                        View Docs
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
