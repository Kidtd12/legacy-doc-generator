"use client";

import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatBytes } from "@/lib/uploads/validator";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { AdminMonitoringOverview } from "@/types/admin";

type MonTab = "analyses" | "docs" | "exports";

function badgeForStatus(status: string): "success" | "warning" | "danger" | "info" | "neutral" {
  if (status === "completed") return "success";
  if (status === "partial" || status === "running" || status === "generating") return "warning";
  if (status === "failed") return "danger";
  if (status === "queued" || status === "pending") return "info";
  return "neutral";
}

export function AdminMonitoringView({ data }: { data: AdminMonitoringOverview }) {
  const [tab, setTab] = useState<MonTab>("analyses");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">System Monitoring</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Monitor AST code analysis runs, documentation generation, and export activity across the platform.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Analysis Statuses</CardTitle>
            <CardDescription>Distribution of AST sessions</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.analysisStatusCounts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No analysis runs yet.</p>
            ) : (
              data.analysisStatusCounts.map((s) => (
                <div key={s.status} className="flex items-center justify-between text-xs">
                  <Badge variant={badgeForStatus(s.status)}>{s.status}</Badge>
                  <span className="font-mono font-semibold text-foreground">{s.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Documentation Runs</CardTitle>
            <CardDescription>Generation status breakdown</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.docStatusCounts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No documentation runs yet.</p>
            ) : (
              data.docStatusCounts.map((s) => (
                <div key={s.status} className="flex items-center justify-between text-xs">
                  <Badge variant={badgeForStatus(s.status)}>{s.status}</Badge>
                  <span className="font-mono font-semibold text-foreground">{s.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Exports by Format</CardTitle>
            <CardDescription>Generated documentation packages</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {data.exportFormatCounts.length === 0 ? (
              <p className="text-xs text-muted-foreground">No exports generated yet.</p>
            ) : (
              data.exportFormatCounts.map((s) => (
                <div key={s.format} className="flex items-center justify-between text-xs">
                  <Badge variant="info">{s.format.toUpperCase()}</Badge>
                  <span className="font-mono font-semibold text-foreground">{s.count}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-2 border-b border-border">
        {(
          [
            { id: "analyses", label: `Analyses (${data.recentAnalyses.length})` },
            { id: "docs", label: `Documentation (${data.recentDocRuns.length})` },
            { id: "exports", label: `Exports (${data.recentExports.length})` },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cn(
              "border-b-2 px-4 py-2.5 text-xs font-semibold transition-colors cursor-pointer",
              tab === item.id
                ? "border-accent text-accent"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            {tab === "analyses" ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Project</th>
                    <th className="px-4 py-3 font-semibold">Owner</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Files</th>
                    <th className="px-4 py-3 font-semibold text-right">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {data.recentAnalyses.map((a) => (
                    <tr key={a.publicId} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 font-semibold text-foreground">{a.projectName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{a.ownerEmail}</td>
                      <td className="px-4 py-3">
                        <Badge variant={badgeForStatus(a.status)}>{a.status}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {a.analyzedFiles}/{a.totalFiles} ({a.failedFiles} err)
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(a.createdAt)}
                      </td>
                    </tr>
                  ))}
                  {data.recentAnalyses.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                        No analysis sessions recorded.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            ) : tab === "docs" ? (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Project</th>
                    <th className="px-4 py-3 font-semibold">Owner</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Output</th>
                    <th className="px-4 py-3 font-semibold text-right">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {data.recentDocRuns.map((d) => (
                    <tr key={d.publicId} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 font-semibold text-foreground">{d.projectName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{d.ownerEmail}</td>
                      <td className="px-4 py-3">
                        <Badge variant={badgeForStatus(d.status)}>{d.status}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {d.docCount} docs • {d.diagramCount} diagrams
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(d.createdAt)}
                      </td>
                    </tr>
                  ))}
                  {data.recentDocRuns.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                        No documentation runs recorded.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-3 font-semibold">Project</th>
                    <th className="px-4 py-3 font-semibold">Owner</th>
                    <th className="px-4 py-3 font-semibold">Format</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold">Size</th>
                    <th className="px-4 py-3 font-semibold text-right">Created</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {data.recentExports.map((e) => (
                    <tr key={e.publicId} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3 font-semibold text-foreground">{e.projectName}</td>
                      <td className="px-4 py-3 text-muted-foreground">{e.ownerEmail}</td>
                      <td className="px-4 py-3">
                        <Badge variant="info">{e.exportFormat.toUpperCase()}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={badgeForStatus(e.status)}>{e.status}</Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground">
                        {e.sizeBytes > 0 ? formatBytes(e.sizeBytes) : "—"}
                      </td>
                      <td className="px-4 py-3 text-right text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(e.createdAt)}
                      </td>
                    </tr>
                  ))}
                  {data.recentExports.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                        No export records found.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
