"use client";

import { ChevronLeft, ChevronRight, Eye, Search, Trash2 } from "lucide-react";
import { useCallback, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { formatBytes } from "@/lib/uploads/validator";
import { formatRelativeDate } from "@/lib/utils";
import type { AdminProjectDetail, AdminProjectItem, PaginatedResult } from "@/types/admin";
import type { ApiErrorPayload } from "@/types/domain";

export function AdminProjectsManager({
  initialData,
}: {
  initialData: PaginatedResult<AdminProjectItem>;
}) {
  const [data, setData] = useState(initialData);
  const [q, setQ] = useState("");
  const [language, setLanguage] = useState("all");
  const [status, setStatus] = useState("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [detail, setDetail] = useState<AdminProjectDetail | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);

  const [deletingProject, setDeletingProject] = useState<AdminProjectItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProjects = useCallback(
    async (opts: { q?: string; language?: string; status?: string; page?: number }) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        const nextQ = (opts.q ?? q).trim();
        if (nextQ) params.set("q", nextQ);
        params.set("language", opts.language ?? language);
        params.set("status", opts.status ?? status);
        params.set("page", String(opts.page ?? 1));
        params.set("pageSize", String(data.pageSize));

        const res = await fetch(`/api/admin/projects?${params.toString()}`, { cache: "no-store" });
        const json = (await res.json().catch(() => null)) as
          | (PaginatedResult<AdminProjectItem> & Partial<ApiErrorPayload>)
          | null;
        if (!res.ok || !json?.items) {
          setError(json?.error?.message ?? "Failed to load projects.");
          return;
        }
        setData(json);
      } catch {
        setError("Network error while loading projects.");
      } finally {
        setLoading(false);
      }
    },
    [q, language, status, data.pageSize]
  );

  async function handleInspect(project: AdminProjectItem) {
    setDetailOpen(true);
    setDetailLoading(true);
    setDetail(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/projects/${project.publicId}`, { cache: "no-store" });
      const json = (await res.json().catch(() => null)) as
        | ({ project?: AdminProjectDetail } & Partial<ApiErrorPayload>)
        | null;
      if (!res.ok || !json?.project) {
        setError(json?.error?.message ?? "Failed to load project details.");
        setDetailOpen(false);
        return;
      }
      setDetail(json.project);
    } catch {
      setError("Network error while loading project details.");
      setDetailOpen(false);
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingProject) return;
    setDeleting(true);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/projects/${deletingProject.publicId}`, {
        method: "DELETE",
      });
      const json = (await res.json().catch(() => null)) as ApiErrorPayload | null;
      if (!res.ok) {
        setError(json?.error?.message ?? "Unable to delete project.");
        return;
      }
      setFeedback(`Deleted project "${deletingProject.name}".`);
      setDeletingProject(null);
      await fetchProjects({ page: data.page });
    } catch {
      setError("Network error while deleting project.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Project Management</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Inspect project metadata, ownership, and analysis status across all users. Private source code contents are never exposed here.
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
              void fetchProjects({ page: 1 });
            }}
            className="relative flex-1"
          >
            <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="search"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search by project name or owner email..."
              className="h-10 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </form>

          <select
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value);
              void fetchProjects({ language: e.target.value, page: 1 });
            }}
            aria-label="Filter by language"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Languages</option>
            <option value="typescript">TypeScript</option>
            <option value="javascript">JavaScript</option>
            <option value="python">Python</option>
            <option value="java">Java</option>
            <option value="mixed">Mixed</option>
          </select>

          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              void fetchProjects({ status: e.target.value, page: 1 });
            }}
            aria-label="Filter by status"
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm"
          >
            <option value="all">All Status</option>
            <option value="empty">Empty</option>
            <option value="uploaded">Uploaded</option>
            <option value="analyzing">Analyzing</option>
            <option value="documented">Documented</option>
            <option value="error">Error</option>
          </select>

          <Button size="sm" onClick={() => void fetchProjects({ page: 1 })} loading={loading}>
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
                  <th className="px-4 py-3 font-semibold">Project</th>
                  <th className="px-4 py-3 font-semibold">Owner</th>
                  <th className="px-4 py-3 font-semibold">Language</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Files / Size</th>
                  <th className="px-4 py-3 font-semibold">Updated</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {data.items.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                      No matching projects found.
                    </td>
                  </tr>
                ) : (
                  data.items.map((p) => (
                    <tr key={p.publicId} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">{p.name}</div>
                        <div className="text-[11px] text-muted-foreground font-mono">
                          {p.analysisCount} analyses • {p.docRunCount} doc runs • {p.exportCount} exports
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-foreground">{p.ownerName}</div>
                        <div className="text-muted-foreground">{p.ownerEmail}</div>
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant="neutral">{p.primaryLanguage}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            p.status === "documented" || p.status === "uploaded"
                              ? "success"
                              : p.status === "error"
                                ? "danger"
                                : p.status === "analyzing"
                                  ? "warning"
                                  : "neutral"
                          }
                        >
                          {p.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                        {p.fileCount} files • {formatBytes(p.totalSizeBytes)}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(p.updatedAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleInspect(p)}
                            title="Inspect project metadata"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProject(p)}
                            title="Delete project"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-danger hover:border-rose-500/40 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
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
          Showing {data.items.length} of {data.total} projects (page {data.page} of {data.totalPages})
        </span>
        <div className="flex items-center gap-1.5">
          <Button
            variant="outline"
            size="sm"
            disabled={data.page <= 1 || loading}
            onClick={() => void fetchProjects({ page: data.page - 1 })}
          >
            <ChevronLeft className="h-3.5 w-3.5" /> Prev
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={data.page >= data.totalPages || loading}
            onClick={() => void fetchProjects({ page: data.page + 1 })}
          >
            Next <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      <Modal
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        title={detail ? detail.name : "Project Metadata"}
        description={detail ? `Owner: ${detail.ownerName} (${detail.ownerEmail})` : undefined}
      >
        {detailLoading ? (
          <p className="text-xs text-muted-foreground py-6 text-center">Loading metadata...</p>
        ) : detail ? (
          <div className="space-y-4 text-xs">
            {detail.description ? (
              <p className="text-muted-foreground">{detail.description}</p>
            ) : null}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Files</span>
                <span className="font-bold text-sm">{detail.fileCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Size</span>
                <span className="font-bold text-sm">{formatBytes(detail.totalSizeBytes)}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Analyses</span>
                <span className="font-bold text-sm">{detail.analysisCount}</span>
              </div>
              <div className="rounded-xl border border-border bg-background p-3">
                <span className="text-muted-foreground block">Exports</span>
                <span className="font-bold text-sm">{detail.exportCount}</span>
              </div>
            </div>
            <div>
              <h3 className="font-semibold text-foreground mb-1.5">Recent Analyses</h3>
              {detail.recentAnalyses.length === 0 ? (
                <p className="text-muted-foreground">No analyses recorded.</p>
              ) : (
                <ul className="divide-y divide-border/70 rounded-xl border border-border">
                  {detail.recentAnalyses.map((a) => (
                    <li key={a.publicId} className="flex items-center justify-between px-3 py-2">
                      <Badge variant={a.status === "failed" ? "danger" : "info"}>{a.status}</Badge>
                      <span className="font-mono text-muted-foreground">
                        {a.analyzedFiles}/{a.totalFiles} files
                      </span>
                      <span className="text-muted-foreground">{formatRelativeDate(a.createdAt)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(deletingProject)}
        onClose={() => setDeletingProject(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Project"
        description={
          deletingProject
            ? `Permanently delete "${deletingProject.name}" owned by ${deletingProject.ownerEmail}? All uploaded files, analyses, documentation, and exports will be removed. This action is audited.`
            : ""
        }
        confirmLabel="Delete Project"
      />
    </div>
  );
}
