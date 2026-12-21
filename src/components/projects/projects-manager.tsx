"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  Code2,
  FileCode2,
  FolderGit2,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ProjectFormModal } from "@/components/projects/project-form-modal";
import { getLanguageVisual } from "@/lib/ui-theme";
import { formatBytes, getDisplayLanguageLabel } from "@/lib/uploads/validator";
import { PROJECT_LANGUAGES, PROJECT_TYPES } from "@/lib/validation/projects";
import { cn, formatRelativeDate } from "@/lib/utils";
import type {
  ApiErrorPayload,
  ProjectListResult,
  ProjectStatus,
  ProjectSummary,
} from "@/types/domain";

const statusVariant: Record<ProjectStatus, "neutral" | "info" | "warning" | "success" | "danger"> = {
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

const projectTypeLabels = Object.fromEntries(
  PROJECT_TYPES.map((t) => [t.value, t.label])
);

export function ProjectsManager({ initialData }: { initialData: ProjectListResult }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [data, setData] = useState<ProjectListResult>(initialData);
  const [viewMode, setViewMode] = useState<"grid" | "table">("grid");
  const [search, setSearch] = useState(searchParams.get("q") ?? "");
  const [language, setLanguage] = useState(searchParams.get("language") ?? "");
  const [status, setStatus] = useState(searchParams.get("status") ?? "");
  const [sort, setSort] = useState("updated_desc");
  const [page, setPage] = useState(initialData.page);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(
    null
  );

  // Modals
  const [formOpen, setFormOpen] = useState(searchParams.get("new") === "1");
  const [editingProject, setEditingProject] = useState<ProjectSummary | null>(null);
  const [deletingProject, setDeletingProject] = useState<ProjectSummary | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchProjects = useCallback(
    async (opts?: {
      q?: string;
      lang?: string;
      st?: string;
      srt?: string;
      pg?: number;
    }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        const qVal = opts?.q ?? search;
        const langVal = opts?.lang ?? language;
        const stVal = opts?.st ?? status;
        const srtVal = opts?.srt ?? sort;
        const pgVal = opts?.pg ?? page;

        if (qVal.trim()) params.set("q", qVal.trim());
        if (langVal) params.set("language", langVal);
        if (stVal) params.set("status", stVal);
        params.set("sort", srtVal);
        params.set("page", String(pgVal));
        params.set("pageSize", "9");

        const response = await fetch(`/api/projects?${params.toString()}`, {
          cache: "no-store",
        });
        if (!response.ok) {
          const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
          setFeedback({
            type: "danger",
            text: payload?.error?.message ?? "Failed to load projects.",
          });
          return;
        }
        const json = (await response.json()) as ProjectListResult;
        setData(json);
      } catch {
        setFeedback({ type: "danger", text: "Network error while loading projects." });
      } finally {
        setLoading(false);
      }
    },
    [language, page, search, sort, status]
  );

  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchProjects({ pg: page });
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, language, status, sort, page]);

  function handleSaved(saved: ProjectSummary, mode: "create" | "edit") {
    setFeedback({
      type: "success",
      text:
        mode === "create"
          ? `Project "${saved.name}" created successfully.`
          : `Project "${saved.name}" updated.`,
    });
    if (mode === "create") {
      router.push(`/projects/${saved.publicId}`);
      router.refresh();
      return;
    }
    fetchProjects({ pg: page });
  }

  async function handleConfirmDelete() {
    if (!deletingProject) return;
    setDeleteLoading(true);
    try {
      const response = await fetch(`/api/projects/${deletingProject.publicId}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
        setFeedback({
          type: "danger",
          text: payload?.error?.message ?? "Unable to delete project.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Deleted project "${deletingProject.name}" and its uploaded files.`,
      });
      setDeletingProject(null);
      await fetchProjects({ pg: data.items.length === 1 && page > 1 ? page - 1 : page });
      router.refresh();
    } catch {
      setFeedback({ type: "danger", text: "Network error while deleting project." });
    } finally {
      setDeleteLoading(false);
    }
  }

  const pageNumbers = Array.from({ length: data.totalPages }, (_, i) => i + 1);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight">My Projects</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage and organize your legacy source code projects.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditingProject(null);
            setFormOpen(true);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          New Project
        </Button>
      </div>

      {feedback ? <Alert variant={feedback.type}>{feedback.text}</Alert> : null}

      {/* Filter Toolbar */}
      <Card className="p-3.5">
        <div className="flex flex-col lg:flex-row gap-3 lg:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search projects..."
              aria-label="Search projects"
              className="h-9.5 w-full rounded-xl border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={language}
              onChange={(e) => {
                setLanguage(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by language"
              className="h-9.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="">All Languages</option>
              {PROJECT_LANGUAGES.map((lang) => (
                <option key={lang.value} value={lang.value}>
                  {lang.label}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => {
                setStatus(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by status"
              className="h-9.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="">All Status</option>
              <option value="empty">Ready</option>
              <option value="uploaded">Active</option>
              <option value="analyzing">Analyzing</option>
              <option value="documented">Documented</option>
              <option value="error">Error</option>
            </select>

            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value);
                setPage(1);
              }}
              aria-label="Sort projects"
              className="h-9.5 rounded-xl border border-border bg-background px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            >
              <option value="created_desc">Newest First</option>
              <option value="updated_desc">Recently Updated</option>
              <option value="name_asc">Name (A → Z)</option>
              <option value="name_desc">Name (Z → A)</option>
              <option value="files_desc">Most Files</option>
            </select>

            <div className="inline-flex rounded-xl border border-border bg-background p-1">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                className={cn(
                  "rounded-lg p-1.5 cursor-pointer transition-colors",
                  viewMode === "grid"
                    ? "bg-accent text-white"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("table")}
                aria-label="Table view"
                className={cn(
                  "rounded-lg p-1.5 cursor-pointer transition-colors",
                  viewMode === "table"
                    ? "bg-accent text-white"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <List className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </Card>

      {/* Content */}
      {loading && data.items.length === 0 ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-80 animate-pulse rounded-2xl border border-border bg-surface" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <EmptyState
          icon={<FolderGit2 className="h-5 w-5" aria-hidden="true" />}
          title={search || language || status ? "No matching projects" : "No projects yet"}
          description={
            search || language || status
              ? "Try adjusting your search or filter criteria."
              : "Create your first project to upload legacy source code files, folders, or ZIP archives."
          }
          action={
            search || language || status ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setLanguage("");
                  setStatus("");
                  setPage(1);
                }}
              >
                Clear filters
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() => {
                  setEditingProject(null);
                  setFormOpen(true);
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                New Project
              </Button>
            )
          }
        />
      ) : viewMode === "grid" ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.items.map((project) => {
            const visual = getLanguageVisual(project.primaryLanguage);
            return (
              <Card
                key={project.publicId}
                className="overflow-hidden flex flex-col hover:border-border-strong hover:-translate-y-0.5 transition-all duration-200 group"
              >
                {/* Signature Colored Gradient Banner */}
                <Link
                  href={`/projects/${project.publicId}`}
                  className={cn(
                    "relative h-32 w-full bg-gradient-to-br flex items-center justify-center overflow-hidden",
                    visual.bannerGradient
                  )}
                >
                  {/* Decorative geometric planes */}
                  <div className="absolute -left-6 -bottom-8 h-28 w-28 rounded-2xl bg-white/10 rotate-12" />
                  <div className="absolute -right-4 -top-6 h-24 w-24 rounded-full bg-white/10" />
                  <div className="absolute right-6 bottom-3 h-10 w-10 rounded-lg bg-black/10 backdrop-blur-xs" />

                  <span className="absolute right-3 top-3 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-semibold text-slate-800 shadow-sm">
                    {statusLabel[project.status]}
                  </span>

                  <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-white/20 backdrop-blur-sm border border-white/30 text-white shadow-lg group-hover:scale-105 transition-transform">
                    <Code2 className="h-7 w-7" aria-hidden="true" />
                  </div>
                </Link>

                {/* Card Body */}
                <div className="flex flex-1 flex-col p-5">
                  <Link href={`/projects/${project.publicId}`} className="block">
                    <h2 className="truncate text-base font-bold text-foreground group-hover:text-accent transition-colors">
                      {project.name}
                    </h2>
                  </Link>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground line-clamp-2 min-h-[2.25rem]">
                    {project.description || "Upload legacy source code files to inspect and document this project."}
                  </p>

                  {/* Tags */}
                  <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-md border px-2 py-0.5 text-[11px] font-medium",
                        visual.chipBg,
                        visual.chipText
                      )}
                    >
                      {getDisplayLanguageLabel(project.primaryLanguage)}
                    </span>
                    <span className="rounded-md border border-border bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {projectTypeLabels[project.projectType] ?? project.projectType}
                    </span>
                  </div>

                  {/* Meta Row */}
                  <div className="mt-4 flex items-center gap-4 text-[11px] text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <FileCode2 className="h-3.5 w-3.5" />
                      {project.fileCount} file{project.fileCount === 1 ? "" : "s"}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5" />
                      {formatRelativeDate(project.updatedAt)}
                    </span>
                  </div>

                  {/* 3-button Action Footer matching reference */}
                  <div className="mt-4 pt-3.5 border-t border-border flex items-center gap-2">
                    <Link
                      href={`/projects/${project.publicId}`}
                      className="flex-1 inline-flex h-8.5 items-center justify-center rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-accent-soft hover:text-accent hover:border-accent/30 transition-colors"
                    >
                      View
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProject(project);
                        setFormOpen(true);
                      }}
                      className="flex-1 inline-flex h-8.5 items-center justify-center rounded-lg border border-border bg-background text-xs font-medium text-foreground hover:bg-surface-muted transition-colors cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${project.name}`}
                      title={`Delete ${project.name}`}
                      onClick={() => setDeletingProject(project)}
                      className="inline-flex h-8.5 w-9 items-center justify-center rounded-lg border border-rose-500/20 bg-rose-500/5 text-danger hover:bg-rose-500/15 transition-colors cursor-pointer shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-surface-muted border-b border-border text-xs font-medium text-muted-foreground uppercase tracking-wider">
                <tr>
                  <th className="px-5 py-3.5">Project</th>
                  <th className="px-4 py-3.5">Language</th>
                  <th className="px-4 py-3.5">Files</th>
                  <th className="px-4 py-3.5">Size</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Updated</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {data.items.map((project) => {
                  const visual = getLanguageVisual(project.primaryLanguage);
                  return (
                    <tr key={project.publicId} className="hover:bg-surface-muted/40 transition-colors">
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/projects/${project.publicId}`}
                          className="flex items-center gap-3 group"
                        >
                          <div
                            className={cn(
                              "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                              visual.iconBg,
                              visual.iconColor
                            )}
                          >
                            <Code2 className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground group-hover:text-accent transition-colors">
                              {project.name}
                            </p>
                            {project.description ? (
                              <p className="text-xs text-muted-foreground truncate max-w-xs">
                                {project.description}
                              </p>
                            ) : null}
                          </div>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium">
                        <span
                          className={cn(
                            "rounded-md border px-2 py-0.5",
                            visual.chipBg,
                            visual.chipText
                          )}
                        >
                          {getDisplayLanguageLabel(project.primaryLanguage)}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs">{project.fileCount}</td>
                      <td className="px-4 py-3.5 font-mono text-xs text-muted-foreground">
                        {formatBytes(project.totalSizeBytes)}
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge variant={statusVariant[project.status]}>
                          {statusLabel[project.status]}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(project.updatedAt)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1.5">
                          <Link
                            href={`/projects/${project.publicId}`}
                            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent-soft hover:text-accent"
                          >
                            View
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProject(project);
                              setFormOpen(true);
                            }}
                            className="rounded-lg border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-surface-muted cursor-pointer"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingProject(project)}
                            className="rounded-lg border border-rose-500/20 bg-rose-500/5 p-1.5 text-danger hover:bg-rose-500/15 cursor-pointer"
                            aria-label={`Delete ${project.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Indigo Numbered Pagination */}
      {data.totalPages > 1 ? (
        <div className="flex items-center justify-center gap-1.5 pt-2">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            aria-label="Previous page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              disabled={loading}
              onClick={() => setPage(num)}
              className={cn(
                "inline-flex h-8 min-w-8 items-center justify-center rounded-lg px-2 text-xs font-semibold transition-all cursor-pointer",
                num === data.page
                  ? "btn-gradient text-white"
                  : "border border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground"
              )}
            >
              {num}
            </button>
          ))}
          <button
            type="button"
            disabled={page >= data.totalPages || loading}
            onClick={() => setPage((p) => Math.min(data.totalPages, p + 1))}
            aria-label="Next page"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-surface text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <ProjectFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
        project={editingProject}
      />

      <ConfirmDialog
        open={Boolean(deletingProject)}
        onClose={() => setDeletingProject(null)}
        onConfirm={handleConfirmDelete}
        loading={deleteLoading}
        title="Delete Project"
        description={
          deletingProject
            ? `Permanently delete "${deletingProject.name}" and all ${deletingProject.fileCount} uploaded source file(s)? This action cannot be undone.`
            : ""
        }
        confirmLabel="Delete Project"
      />
    </div>
  );
}
