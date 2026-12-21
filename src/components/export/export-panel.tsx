"use client";

import {
  Archive,
  CheckCircle2,
  Download,
  FileCode,
  FileText,
  FolderArchive,
  Loader2,
  Trash2,
  XCircle,
} from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { formatBytes } from "@/lib/uploads/validator";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { DocumentationRunSummary } from "@/types/documentation";
import type { ApiErrorPayload } from "@/types/domain";
import {
  ALL_EXPORT_SECTIONS,
  EXPORT_SECTION_OPTIONS,
  type DocumentationExportSummary,
  type ExportFormat,
  type ExportSectionKey,
  type ExportStatus,
} from "@/types/export";

const FORMAT_OPTIONS: Array<{
  value: ExportFormat;
  title: string;
  subtitle: string;
  icon: typeof FileText;
  badge: string;
}> = [
  {
    value: "markdown",
    title: "Markdown (.md)",
    subtitle: "Single consolidated Markdown file with table of contents, tables, code blocks, and Mermaid code fences.",
    icon: FileCode,
    badge: "Portable",
  },
  {
    value: "pdf",
    title: "PDF Document (.pdf)",
    subtitle: "Server-generated A4 PDF with cover page, TOC, page numbers, headers/footers, styled tables, and code blocks.",
    icon: FileText,
    badge: "Print-Ready",
  },
  {
    value: "zip",
    title: "Complete ZIP (.zip)",
    subtitle: "Organized folder archive containing README.md, index.md, Markdown docs, PDF, .mmd sources, and metadata.json.",
    icon: FolderArchive,
    badge: "Full Package",
  },
];

const statusVariant: Record<ExportStatus, "neutral" | "warning" | "success" | "danger"> = {
  pending: "neutral",
  generating: "warning",
  completed: "success",
  failed: "danger",
};

const formatBadgeVariant: Record<ExportFormat, "info" | "neutral" | "success"> = {
  markdown: "info",
  pdf: "danger" as "neutral",
  zip: "success",
};

export function ExportPanel({
  projectId,
  projectName,
  docRuns,
  initialExports,
  onGoToDocumentation,
}: {
  projectId: string;
  projectName: string;
  docRuns: DocumentationRunSummary[];
  initialExports: DocumentationExportSummary[];
  onGoToDocumentation: () => void;
}) {
  const usableRuns = docRuns.filter((r) => r.status === "completed" || r.status === "partial");

  const [exportsList, setExportsList] = useState<DocumentationExportSummary[]>(initialExports);
  const [format, setFormat] = useState<ExportFormat>("zip");
  const [selectedRunId, setSelectedRunId] = useState<string>(usableRuns[0]?.publicId ?? "");
  const [selectedSections, setSelectedSections] = useState<ExportSectionKey[]>([
    ...ALL_EXPORT_SECTIONS,
  ]);
  const [includeDiagrams, setIncludeDiagrams] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successItem, setSuccessItem] = useState<DocumentationExportSummary | null>(null);
  const [deletingItem, setDeletingItem] = useState<DocumentationExportSummary | null>(null);
  const [deleting, setDeleting] = useState(false);

  function toggleSection(key: ExportSectionKey) {
    setSelectedSections((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  }

  async function handleExport() {
    if (submitting) return;
    if (!selectedRunId) {
      setError("Generate documentation before exporting.");
      return;
    }
    if (selectedSections.length === 0) {
      setError("Select at least one documentation section to export.");
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccessItem(null);

    try {
      const response = await fetch(`/api/projects/${projectId}/exports`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentationRunId: selectedRunId,
          format,
          sections: selectedSections,
          includeDiagrams,
        }),
      });

      const json = (await response.json().catch(() => null)) as
        | ({ exportItem?: DocumentationExportSummary } & Partial<ApiErrorPayload>)
        | null;

      if (!response.ok || !json?.exportItem) {
        setError(json?.error?.message ?? "Failed to generate export.");
        return;
      }

      const item = json.exportItem;
      setExportsList((prev) => [item, ...prev.filter((e) => e.publicId !== item.publicId)]);
      setSuccessItem(item);
    } catch {
      setError("Network error while generating export.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/projects/${projectId}/exports/${deletingItem.publicId}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as ApiErrorPayload | null;
        setError(json?.error?.message ?? "Unable to delete export.");
        return;
      }
      setExportsList((prev) => prev.filter((e) => e.publicId !== deletingItem.publicId));
      if (successItem?.publicId === deletingItem.publicId) {
        setSuccessItem(null);
      }
      setDeletingItem(null);
    } catch {
      setError("Network error while deleting export.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="p-4 sm:p-7 space-y-6 max-w-6xl w-full mx-auto">
      {usableRuns.length === 0 ? (
        <EmptyState
          icon={<Archive className="h-5 w-5" aria-hidden="true" />}
          title="No documentation ready to export"
          description={`Run AST analysis and generate documentation for "${projectName}" first, then export it as Markdown, PDF, or a complete ZIP package.`}
          action={
            <Button onClick={onGoToDocumentation}>
              <FileText className="h-4 w-4" />
              Go to Documentation
            </Button>
          }
        />
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Export Documentation</CardTitle>
            <CardDescription>
              Export real generated documentation stored in MySQL. Environment files, credentials, and session tokens are never included.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {error ? (
              <Alert variant="danger" onDismiss={() => setError(null)}>
                {error}
              </Alert>
            ) : null}

            {successItem ? (
              <div className="space-y-3">
                <Alert
                  variant="success"
                  title="Export ready for download"
                  onDismiss={() => setSuccessItem(null)}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <span>
                      Created <strong>{successItem.filename}</strong> ({formatBytes(successItem.sizeBytes)}).
                    </span>
                    <a
                      href={`/api/projects/${projectId}/exports/${successItem.publicId}/download`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download {successItem.exportFormat.toUpperCase()}
                    </a>
                  </div>
                </Alert>
                {successItem.warnings.length > 0 ? (
                  <Alert variant="warning" title="Export notes">
                    <ul className="list-disc pl-4 space-y-1 text-xs">
                      {successItem.warnings.map((w, idx) => (
                        <li key={idx}>{w}</li>
                      ))}
                    </ul>
                  </Alert>
                ) : null}
              </div>
            ) : null}

            {/* Format selector */}
            <div className="space-y-2.5">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                1. Choose Export Format
              </label>
              <div className="grid gap-3 md:grid-cols-3">
                {FORMAT_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const active = format === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setFormat(opt.value)}
                      disabled={submitting}
                      className={cn(
                        "flex flex-col items-start rounded-2xl border p-4 text-left transition-all cursor-pointer",
                        active
                          ? "border-accent bg-accent-soft/60 ring-2 ring-accent/20"
                          : "border-border bg-background hover:bg-surface-muted/70"
                      )}
                    >
                      <div className="flex w-full items-center justify-between gap-2 mb-2.5">
                        <div
                          className={cn(
                            "flex h-9 w-9 items-center justify-center rounded-xl",
                            active
                              ? "bg-accent text-white"
                              : "bg-surface-muted text-muted-foreground"
                          )}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <Badge variant={active ? "info" : "neutral"}>{opt.badge}</Badge>
                      </div>
                      <span className="text-sm font-semibold text-foreground">{opt.title}</span>
                      <span className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {opt.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Documentation Run Version */}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <label
                  htmlFor="export-doc-run"
                  className="text-xs font-semibold uppercase tracking-wider text-muted-foreground block"
                >
                  2. Documentation Version
                </label>
                <select
                  id="export-doc-run"
                  value={selectedRunId}
                  onChange={(e) => setSelectedRunId(e.target.value)}
                  disabled={submitting}
                  className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  {usableRuns.map((run) => (
                    <option key={run.publicId} value={run.publicId}>
                      {run.publicId.slice(0, 8)} — {run.docCount} docs, {run.diagramCount} diagrams (
                      {run.status}) — {formatRelativeDate(run.createdAt)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-2 flex flex-col justify-end">
                <label className="flex items-center gap-2.5 rounded-xl border border-border bg-background px-3.5 py-2.5 cursor-pointer hover:bg-surface-muted/60">
                  <input
                    type="checkbox"
                    checked={includeDiagrams}
                    onChange={(e) => setIncludeDiagrams(e.target.checked)}
                    disabled={submitting}
                    className="h-4 w-4 rounded accent-accent"
                  />
                  <span className="text-xs font-medium text-foreground">
                    Include Mermaid diagrams (source specs in PDF; standalone .mmd files in ZIP)
                  </span>
                </label>
              </div>
            </div>

            {/* Section Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  3. Select Documentation Sections ({selectedSections.length}/
                  {EXPORT_SECTION_OPTIONS.length})
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setSelectedSections([...ALL_EXPORT_SECTIONS])}
                    className="text-accent hover:underline font-medium cursor-pointer"
                  >
                    Select all
                  </button>
                  <span className="text-muted-foreground">•</span>
                  <button
                    type="button"
                    onClick={() => setSelectedSections([])}
                    className="text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {EXPORT_SECTION_OPTIONS.map((opt) => {
                  const checked = selectedSections.includes(opt.key);
                  return (
                    <label
                      key={opt.key}
                      className={cn(
                        "flex items-start gap-2.5 rounded-xl border px-3 py-2.5 cursor-pointer transition-colors",
                        checked
                          ? "border-accent/40 bg-accent-soft/40"
                          : "border-border bg-background hover:bg-surface-muted/50"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleSection(opt.key)}
                        disabled={submitting}
                        className="mt-0.5 h-3.5 w-3.5 rounded accent-accent"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-foreground">
                          {opt.label}
                        </span>
                        <span className="block text-[11px] text-muted-foreground truncate">
                          {opt.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="text-xs text-muted-foreground">
                {submitting
                  ? `Generating ${format.toUpperCase()} export on the server from MySQL records...`
                  : "Exports are stored securely in MySQL and delivered via authenticated downloads."}
              </p>
              <Button
                onClick={handleExport}
                loading={submitting}
                disabled={submitting || selectedSections.length === 0}
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                {submitting
                  ? `Generating ${format.toUpperCase()}...`
                  : `Generate ${format.toUpperCase()} Export`}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Export History for this Project */}
      <Card>
        <CardHeader>
          <CardTitle>Export History</CardTitle>
          <CardDescription>
            Previous documentation exports for {projectName}. Completed artifacts can be downloaded or deleted anytime.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {exportsList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
              No exports generated yet for this project.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-left text-xs">
                <thead className="bg-surface-muted border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Format</th>
                    <th className="px-4 py-2.5 font-semibold">Filename</th>
                    <th className="px-4 py-2.5 font-semibold">Status</th>
                    <th className="px-4 py-2.5 font-semibold">Size</th>
                    <th className="px-4 py-2.5 font-semibold">Created</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {exportsList.map((item) => (
                    <tr key={item.publicId} className="hover:bg-surface-muted/40">
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            item.exportFormat === "pdf"
                              ? "warning"
                              : formatBadgeVariant[item.exportFormat]
                          }
                        >
                          {item.exportFormat.toUpperCase()}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px] text-foreground max-w-xs">
                        <div className="truncate" title={item.filename}>
                          {item.filename}
                        </div>
                        {item.sha256Hash ? (
                          <div className="text-[10px] text-muted-foreground">
                            SHA-256: {item.sha256Hash.slice(0, 12)}…
                          </div>
                        ) : null}
                        {item.errorMessage ? (
                          <div className="text-[10px] text-danger mt-0.5">{item.errorMessage}</div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={statusVariant[item.status]}>
                          {item.status === "completed" ? (
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                          ) : item.status === "failed" ? (
                            <XCircle className="h-3 w-3 mr-1" />
                          ) : null}
                          {item.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                        {item.sizeBytes > 0 ? formatBytes(item.sizeBytes) : "—"}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                        {formatRelativeDate(item.createdAt)}
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {item.status === "completed" ? (
                            <a
                              href={`/api/projects/${projectId}/exports/${item.publicId}/download`}
                              className="inline-flex items-center gap-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-[11px] font-semibold text-foreground hover:bg-surface-muted transition-colors"
                            >
                              <Download className="h-3 w-3" />
                              Download
                            </a>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => setDeletingItem(item)}
                            title="Delete export"
                            aria-label={`Delete export ${item.filename}`}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-danger hover:border-rose-500/40 cursor-pointer transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
        loading={deleting}
        title="Delete Export"
        description={
          deletingItem
            ? `Permanently delete "${deletingItem.filename}" from export history?`
            : ""
        }
        confirmLabel="Delete Export"
      />
    </div>
  );
}
