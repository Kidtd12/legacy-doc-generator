"use client";

import { useRouter } from "next/navigation";
import {
  Archive,
  BarChart3,
  BookOpen,
  Code2,
  FileCode2,
  FolderOpen,
  HardDrive,
  PanelLeft,
  Pencil,
  Play,
  Settings,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AnalysisPanel } from "@/components/analysis/analysis-panel";
import { DocumentationPanel } from "@/components/documentation/documentation-panel";
import { ExportPanel } from "@/components/export/export-panel";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { CodePreviewPane } from "@/components/files/code-viewer";
import { FileExplorerTree } from "@/components/files/file-tree";
import { UploadSourceModal } from "@/components/files/upload-modal";
import { ProjectFormModal } from "@/components/projects/project-form-modal";
import type { DocSectionSelection } from "@/lib/documentation/types";
import { getLanguageVisual } from "@/lib/ui-theme";
import { formatBytes, getDisplayLanguageLabel } from "@/lib/uploads/validator";
import { PROJECT_TYPES } from "@/lib/validation/projects";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { AnalysisSessionDetail, AnalysisSessionSummary } from "@/types/analysis";
import type { DocumentationRunDetail, DocumentationRunSummary } from "@/types/documentation";
import type { DocumentationExportSummary } from "@/types/export";
import type {
  ApiErrorPayload,
  ProjectStatus,
  ProjectSummary,
  SourceFileItem,
  SourceFileWithContent,
  UploadResultSummary,
} from "@/types/domain";

type WorkspaceTab =
  | "overview"
  | "files"
  | "analysis"
  | "documentation"
  | "export"
  | "statistics"
  | "settings";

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

const projectTypeLabels = Object.fromEntries(PROJECT_TYPES.map((t) => [t.value, t.label]));

export function ProjectWorkspace({
  initialProject,
  initialFiles,
  initialSessions = [],
  initialAnalysisDetail = null,
  initialDocRuns = [],
  initialDocDetail = null,
  initialExports = [],
  initialTab,
}: {
  initialProject: ProjectSummary;
  initialFiles: SourceFileItem[];
  initialSessions?: AnalysisSessionSummary[];
  initialAnalysisDetail?: AnalysisSessionDetail | null;
  initialDocRuns?: DocumentationRunSummary[];
  initialDocDetail?: DocumentationRunDetail | null;
  initialExports?: DocumentationExportSummary[];
  initialTab?: WorkspaceTab;
}) {
  const router = useRouter();
  const visual = getLanguageVisual(initialProject.primaryLanguage);

  const [project, setProject] = useState<ProjectSummary>(initialProject);
  const [files, setFiles] = useState<SourceFileItem[]>(initialFiles);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>(
    initialTab ?? (initialFiles.length > 0 ? "files" : "overview")
  );
  const [explorerOpen, setExplorerOpen] = useState(true);

  // AST analysis state (Phase 4)
  const [analysisSessions, setAnalysisSessions] =
    useState<AnalysisSessionSummary[]>(initialSessions);
  const [analysisDetail, setAnalysisDetail] =
    useState<AnalysisSessionDetail | null>(initialAnalysisDetail);
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Documentation generation state (Phase 5)
  const [docRuns, setDocRuns] = useState<DocumentationRunSummary[]>(initialDocRuns);
  const [docDetail, setDocDetail] = useState<DocumentationRunDetail | null>(initialDocDetail);
  const [generatingDocs, setGeneratingDocs] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);

  // Code preview tabs
  const [openTabs, setOpenTabs] = useState<SourceFileItem[]>([]);
  const [activeTabId, setActiveTabId] = useState<number | null>(null);
  const [fileCache, setFileCache] = useState<Record<number, SourceFileWithContent>>({});
  const [fileLoading, setFileLoading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);

  // Modals & feedback
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteProjectOpen, setDeleteProjectOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);
  const [deletingFile, setDeletingFile] = useState<SourceFileItem | null>(null);
  const [deleteFileLoading, setDeleteFileLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "danger"; text: string } | null>(
    null
  );

  const totalLines = useMemo(() => files.reduce((sum, f) => sum + f.lineCount, 0), [files]);
  const totalBytes = useMemo(() => files.reduce((sum, f) => sum + f.sizeBytes, 0), [files]);

  const languageBreakdown = useMemo(() => {
    const counts = new Map<string, { files: number; lines: number; bytes: number }>();
    for (const f of files) {
      const prev = counts.get(f.language) ?? { files: 0, lines: 0, bytes: 0 };
      counts.set(f.language, {
        files: prev.files + 1,
        lines: prev.lines + f.lineCount,
        bytes: prev.bytes + f.sizeBytes,
      });
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1].files - a[1].files)
      .map(([lang, stats]) => ({
        language: lang,
        label: getDisplayLanguageLabel(lang),
        ...stats,
        percent: files.length > 0 ? Math.round((stats.files / files.length) * 100) : 0,
      }));
  }, [files]);

  const largestFiles = useMemo(
    () => [...files].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 6),
    [files]
  );

  async function refreshFilesAndProject() {
    const [projRes, filesRes] = await Promise.all([
      fetch(`/api/projects/${project.publicId}`, { cache: "no-store" }),
      fetch(`/api/projects/${project.publicId}/files`, { cache: "no-store" }),
    ]);
    if (projRes.ok) {
      const pJson = (await projRes.json()) as { project: ProjectSummary };
      setProject(pJson.project);
    }
    if (filesRes.ok) {
      const fJson = (await filesRes.json()) as { files: SourceFileItem[] };
      setFiles(fJson.files);
      const validIds = new Set(fJson.files.map((f) => f.id));
      setOpenTabs((prev) => prev.filter((t) => validIds.has(t.id)));
      setFileCache({});
    }
  }

  async function handleSelectFile(file: SourceFileItem) {
    setActiveTab("files");
    setActiveTabId(file.id);
    setFileError(null);
    setOpenTabs((prev) => (prev.some((t) => t.id === file.id) ? prev : [...prev, file]));
    if (fileCache[file.id]) return;

    setFileLoading(true);
    try {
      const response = await fetch(`/api/projects/${project.publicId}/files/${file.id}`, {
        cache: "no-store",
      });
      const json = (await response.json().catch(() => null)) as
        | ({ file?: SourceFileWithContent } & Partial<ApiErrorPayload>)
        | null;

      if (!response.ok || !json?.file) {
        setFileError(json?.error?.message ?? "Failed to load source file content.");
        return;
      }
      setFileCache((prev) => ({ ...prev, [file.id]: json.file! }));
    } catch {
      setFileError("Network error while loading source file.");
    } finally {
      setFileLoading(false);
    }
  }

  function handleCloseTab(fileId: number) {
    setOpenTabs((prev) => {
      const next = prev.filter((t) => t.id !== fileId);
      if (activeTabId === fileId) {
        setActiveTabId(next.length > 0 ? next[next.length - 1].id : null);
      }
      return next;
    });
  }

  async function handleUploaded(summary: UploadResultSummary) {
    await refreshFilesAndProject();
    if (summary.uploaded.length > 0 || summary.replaced.length > 0) {
      setActiveTab("files");
    }
    setFeedback({
      type: "success",
      text: `Upload complete: ${summary.uploaded.length} uploaded, ${summary.replaced.length} replaced, ${summary.skipped.length} skipped, ${summary.rejected.length} rejected.`,
    });
  }

  async function handleConfirmDeleteFile() {
    if (!deletingFile) return;
    setDeleteFileLoading(true);
    try {
      const response = await fetch(
        `/api/projects/${project.publicId}/files/${deletingFile.id}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
        setFeedback({ type: "danger", text: payload?.error?.message ?? "Unable to delete file." });
        return;
      }
      handleCloseTab(deletingFile.id);
      setFeedback({ type: "success", text: `Deleted "${deletingFile.relativePath}".` });
      setDeletingFile(null);
      await refreshFilesAndProject();
    } catch {
      setFeedback({ type: "danger", text: "Network error while deleting file." });
    } finally {
      setDeleteFileLoading(false);
    }
  }

  async function handleRunAnalysis() {
    setActiveTab("analysis");
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const response = await fetch(`/api/projects/${project.publicId}/analysis`, {
        method: "POST",
      });
      const json = (await response.json().catch(() => null)) as
        | ({ detail?: AnalysisSessionDetail } & Partial<ApiErrorPayload>)
        | null;

      if (!response.ok || !json?.detail) {
        setAnalysisError(json?.error?.message ?? "AST analysis failed.");
        return;
      }

      setAnalysisDetail(json.detail);
      setAnalysisSessions((prev) => [
        json.detail!.session,
        ...prev.filter((s) => s.publicId !== json.detail!.session.publicId),
      ]);
      await refreshFilesAndProject();
      router.refresh();
    } catch {
      setAnalysisError("Network error while running AST analysis.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleSelectAnalysisSession(sessionPublicId: string) {
    if (!sessionPublicId) return;
    setAnalysisError(null);
    try {
      const response = await fetch(
        `/api/projects/${project.publicId}/analysis/${sessionPublicId}`,
        { cache: "no-store" }
      );
      const json = (await response.json().catch(() => null)) as
        | ({ detail?: AnalysisSessionDetail } & Partial<ApiErrorPayload>)
        | null;
      if (!response.ok || !json?.detail) {
        setAnalysisError(json?.error?.message ?? "Failed to load analysis session.");
        return;
      }
      setAnalysisDetail(json.detail);
    } catch {
      setAnalysisError("Network error while loading analysis session.");
    }
  }

  async function handleGenerateDocs(opts: {
    analysisSessionId?: string;
    sections: DocSectionSelection;
  }) {
    setActiveTab("documentation");
    setGeneratingDocs(true);
    setDocError(null);
    try {
      const response = await fetch(`/api/projects/${project.publicId}/documentation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(opts),
      });
      const json = (await response.json().catch(() => null)) as
        | ({ detail?: DocumentationRunDetail } & Partial<ApiErrorPayload>)
        | null;

      if (!response.ok || !json?.detail) {
        setDocError(json?.error?.message ?? "Documentation generation failed.");
        return;
      }

      setDocDetail(json.detail);
      setDocRuns((prev) => [
        json.detail!.run,
        ...prev.filter((r) => r.publicId !== json.detail!.run.publicId),
      ]);
      await refreshFilesAndProject();
      router.refresh();
    } catch {
      setDocError("Network error while generating documentation.");
    } finally {
      setGeneratingDocs(false);
    }
  }

  async function handleSelectDocRun(runPublicId: string) {
    if (!runPublicId) return;
    setDocError(null);
    try {
      const response = await fetch(
        `/api/projects/${project.publicId}/documentation/${runPublicId}`,
        { cache: "no-store" }
      );
      const json = (await response.json().catch(() => null)) as
        | ({ detail?: DocumentationRunDetail } & Partial<ApiErrorPayload>)
        | null;
      if (!response.ok || !json?.detail) {
        setDocError(json?.error?.message ?? "Failed to load documentation version.");
        return;
      }
      setDocDetail(json.detail);
    } catch {
      setDocError("Network error while loading documentation version.");
    }
  }

  async function handleConfirmDeleteProject() {
    setDeletingProject(true);
    try {
      const response = await fetch(`/api/projects/${project.publicId}`, { method: "DELETE" });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as ApiErrorPayload | null;
        setFeedback({
          type: "danger",
          text: payload?.error?.message ?? "Unable to delete project.",
        });
        return;
      }
      router.push("/projects");
      router.refresh();
    } catch {
      setFeedback({ type: "danger", text: "Network error while deleting project." });
    } finally {
      setDeletingProject(false);
    }
  }

  const activeFile = activeTabId ? fileCache[activeTabId] ?? null : null;

  return (
    <div className="flex flex-1 flex-col min-h-[calc(100vh-4rem)] bg-background">
      {/* Rich Project Header Banner matching reference */}
      <div className="bg-surface border-b border-border px-4 sm:px-7 pt-5 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div
              className={cn(
                "flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-md",
                visual.bannerGradient
              )}
            >
              <Code2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="truncate text-xl font-bold tracking-tight text-foreground">
                  {project.name}
                </h1>
                <Badge variant={statusVariant[project.status]}>
                  {statusLabel[project.status]}
                </Badge>
              </div>
              <p className="text-xs text-muted-foreground truncate max-w-xl mt-0.5">
                {project.description ||
                  `${getDisplayLanguageLabel(project.primaryLanguage)} • ${projectTypeLabels[project.projectType] ?? project.projectType}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              onClick={handleRunAnalysis}
              loading={analyzing}
              disabled={files.length === 0}
              title={files.length === 0 ? "Upload files first" : "Run static AST analysis"}
            >
              <Play className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {analyzing ? "Analyzing..." : "Analyze Project"}
              </span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setUploadOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Upload Files</span>
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
              <Pencil className="h-3.5 w-3.5" />
              <span className="hidden lg:inline">Edit</span>
            </Button>
          </div>
        </div>

        {/* Workspace Tabs matching reference */}
        <div className="mt-4 flex items-center gap-1 overflow-x-auto">
          {(
            [
              { id: "overview", label: "Overview", icon: FolderOpen },
              { id: "files", label: `Files (${files.length})`, icon: FileCode2 },
              { id: "analysis", label: "Analysis", icon: Sparkles },
              { id: "documentation", label: "Documentation", icon: BookOpen },
              { id: "export", label: "Export", icon: Archive },
              { id: "statistics", label: "Statistics", icon: BarChart3 },
              { id: "settings", label: "Settings", icon: Settings },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer",
                  isActive
                    ? "border-accent text-accent"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {feedback ? (
        <div className="px-4 sm:px-7 pt-3 shrink-0">
          <Alert variant={feedback.type} onDismiss={() => setFeedback(null)}>
            {feedback.text}
          </Alert>
        </div>
      ) : null}

      {/* Tab Body */}
      {activeTab === "files" ? (
        <div className="flex flex-1 min-h-[540px] m-3 sm:m-5 rounded-2xl border border-border bg-surface overflow-hidden shadow-[0_4px_20px_rgba(20,24,48,0.04)]">
          {/* Explorer Toggle + Left File Tree */}
          {explorerOpen ? (
            <aside className="w-64 shrink-0 border-r border-border bg-surface flex flex-col overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-surface-muted/40">
                <span className="text-[11px] font-bold text-foreground">File Explorer</span>
                <button
                  type="button"
                  onClick={() => setExplorerOpen(false)}
                  title="Collapse Explorer"
                  className="rounded p-1 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
                >
                  <PanelLeft className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                <FileExplorerTree
                  files={files}
                  activeFileId={activeTabId}
                  onSelectFile={handleSelectFile}
                  onDeleteFile={(file) => setDeletingFile(file)}
                />
              </div>
            </aside>
          ) : (
            <div className="border-r border-border bg-surface-muted/50 p-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setExplorerOpen(true)}
                title="Show Explorer"
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface hover:text-foreground cursor-pointer"
              >
                <PanelLeft className="h-4 w-4" />
              </button>
            </div>
          )}

          {/* Center Dark Code Editor + Right File Info Inspector */}
          <CodePreviewPane
            tabs={openTabs}
            activeTabId={activeTabId}
            onSelectTab={(id) => {
              const found = files.find((f) => f.id === id) ?? openTabs.find((t) => t.id === id);
              if (found) handleSelectFile(found);
            }}
            onCloseTab={handleCloseTab}
            onDeleteFile={(file) => setDeletingFile(file)}
            activeFile={activeFile}
            loading={fileLoading}
            error={fileError}
          />
        </div>
      ) : activeTab === "analysis" ? (
        <AnalysisPanel
          projectId={project.publicId}
          fileCount={files.length}
          sessions={analysisSessions}
          detail={analysisDetail}
          analyzing={analyzing}
          error={analysisError}
          onRunAnalysis={handleRunAnalysis}
          onSelectSession={handleSelectAnalysisSession}
        />
      ) : activeTab === "documentation" ? (
        <DocumentationPanel
          analysisSessions={analysisSessions}
          runs={docRuns}
          detail={docDetail}
          generating={generatingDocs}
          error={docError}
          onGenerate={handleGenerateDocs}
          onSelectRun={handleSelectDocRun}
        />
      ) : activeTab === "export" ? (
        <ExportPanel
          projectId={project.publicId}
          projectName={project.name}
          docRuns={docRuns}
          initialExports={initialExports}
          onGoToDocumentation={() => setActiveTab("documentation")}
        />
      ) : activeTab === "overview" ? (
        <div className="p-4 sm:p-7 space-y-6 max-w-6xl w-full mx-auto">
          <div className="grid gap-4 sm:grid-cols-3">
            <Card>
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Source Files</p>
                  <p className="text-3xl font-bold tabular-nums mt-1">{files.length}</p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-sky-500/12 text-sky-600 dark:text-sky-400">
                  <FileCode2 className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Total Lines</p>
                  <p className="text-3xl font-bold tabular-nums mt-1">
                    {totalLines.toLocaleString()}
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-500/12 text-indigo-600 dark:text-indigo-400">
                  <Code2 className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-medium text-muted-foreground">Code Size</p>
                  <p className="text-3xl font-bold tabular-nums mt-1">
                    {formatBytes(totalBytes)}
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <HardDrive className="h-5 w-5" />
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardContent className="p-6 space-y-5">
              <div>
                <h2 className="text-base font-semibold text-foreground">About this Project</h2>
                <p className="mt-1.5 text-sm text-muted-foreground max-w-3xl">
                  {project.description || "No description provided yet."}
                </p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 border-t border-border pt-4 text-xs">
                <div>
                  <span className="text-muted-foreground block mb-1">Primary Language</span>
                  <span className="font-semibold text-foreground">
                    {getDisplayLanguageLabel(project.primaryLanguage)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-1">Project Type</span>
                  <span className="font-semibold text-foreground">
                    {projectTypeLabels[project.projectType] ?? project.projectType}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-1">Tech Stack</span>
                  <span className="font-mono text-foreground">
                    {project.techStack || "Not specified"}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block mb-1">Last Updated</span>
                  <span className="text-foreground">{formatRelativeDate(project.updatedAt)}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {files.length === 0 ? (
            <EmptyState
              icon={<Upload className="h-5 w-5" aria-hidden="true" />}
              title="Ready for legacy source code"
              description="Upload single files, multiple files, folders, or a ZIP archive to unlock the 3-column IDE explorer and syntax-highlighted preview."
              action={
                <Button onClick={() => setUploadOpen(true)}>
                  <Upload className="h-4 w-4" />
                  Upload Source Code
                </Button>
              }
            />
          ) : null}
        </div>
      ) : activeTab === "statistics" ? (
        <div className="p-4 sm:p-7 space-y-6 max-w-6xl w-full mx-auto">
          {files.length === 0 ? (
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="No statistics yet"
              description="Upload source files to view language distribution and file size breakdowns."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardContent className="p-6 space-y-4">
                  <h2 className="text-base font-semibold">Language Breakdown</h2>
                  <div className="space-y-3.5">
                    {languageBreakdown.map((item) => (
                      <div key={item.language} className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-semibold text-foreground">{item.label}</span>
                          <span className="font-mono text-muted-foreground">
                            {item.files} file{item.files === 1 ? "" : "s"} • {item.lines} lines (
                            {item.percent}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
                          <div
                            className="h-full rounded-full btn-gradient"
                            style={{ width: `${Math.max(item.percent, 4)}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="p-6 space-y-4">
                  <h2 className="text-base font-semibold">Largest Files</h2>
                  <ul className="divide-y divide-border text-xs">
                    {largestFiles.map((f) => (
                      <li key={f.id} className="py-2.5 flex items-center justify-between gap-3">
                        <button
                          type="button"
                          onClick={() => handleSelectFile(f)}
                          className="truncate font-mono text-foreground hover:text-accent text-left cursor-pointer"
                        >
                          {f.relativePath}
                        </button>
                        <span className="font-mono text-muted-foreground shrink-0">
                          {formatBytes(f.sizeBytes)} • {f.lineCount}L
                        </span>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      ) : (
        <div className="p-4 sm:p-7 space-y-6 max-w-3xl w-full">
          <Card>
            <CardContent className="p-6 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-foreground">Project Metadata</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Update the name, description, primary language, or technology stack.
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" />
                Edit Details
              </Button>
            </CardContent>
          </Card>

          <Card className="border-rose-500/30">
            <CardContent className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-danger">Delete Project</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Permanently remove &ldquo;{project.name}&rdquo; and all {files.length} uploaded
                  source file(s).
                </p>
              </div>
              <Button variant="danger" size="sm" onClick={() => setDeleteProjectOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" />
                Delete Project
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modals */}
      <UploadSourceModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        projectId={project.publicId}
        projectName={project.name}
        onUploaded={handleUploaded}
      />

      <ProjectFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        project={project}
        onSaved={(saved) => {
          setProject(saved);
          setFeedback({ type: "success", text: `Updated project "${saved.name}".` });
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingFile)}
        onClose={() => setDeletingFile(null)}
        onConfirm={handleConfirmDeleteFile}
        loading={deleteFileLoading}
        title="Delete Source File"
        description={
          deletingFile
            ? `Permanently delete "${deletingFile.relativePath}" from this project?`
            : ""
        }
        confirmLabel="Delete File"
      />

      <ConfirmDialog
        open={deleteProjectOpen}
        onClose={() => setDeleteProjectOpen(false)}
        onConfirm={handleConfirmDeleteProject}
        loading={deletingProject}
        title="Delete Project"
        description={`Permanently delete "${project.name}" and all ${files.length} uploaded source file(s)? This action cannot be undone.`}
        confirmLabel="Delete Project"
      />
    </div>
  );
}
