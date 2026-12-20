"use client";

import Link from "next/link";
import { Archive, CheckCircle2, Download, ExternalLink, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { formatBytes } from "@/lib/uploads/validator";
import { formatRelativeDate } from "@/lib/utils";
import type { ApiErrorPayload } from "@/types/domain";
import type { DocumentationExportSummary, ExportFormat, ExportStatus } from "@/types/export";

const statusVariant: Record<ExportStatus, "neutral" | "warning" | "success" | "danger"> = {
  pending: "neutral",
  generating: "warning",
  completed: "success",
  failed: "danger",
};

const formatVariant: Record<ExportFormat, "info" | "warning" | "success"> = {
  markdown: "info",
  pdf: "warning",
  zip: "success",
};

export function ExportsHistoryTable({
  initialExports,
}: {
  initialExports: DocumentationExportSummary[];
}) {
  const [exportsList, setExportsList] = useState(initialExports);
  const [filterFormat, setFilterFormat] = useState<"all" | ExportFormat>("all");
  const [deletingItem, setDeletingItem] = useState<DocumentationExportSummary | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const visible =
    filterFormat === "all"
      ? exportsList
      : exportsList.filter((item) => item.exportFormat === filterFormat);

  async function handleConfirmDelete() {
    if (!deletingItem) return;
    setDeleting(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/projects/${deletingItem.projectPublicId}/exports/${deletingItem.publicId}`,
        { method: "DELETE" }
      );
      if (!response.ok) {
        const json = (await response.json().catch(() => null)) as ApiErrorPayload | null;
        setError(json?.error?.message ?? "Unable to delete export.");
        return;
      }
      setExportsList((prev) => prev.filter((e) => e.publicId !== deletingItem.publicId));
      setDeletingItem(null);
    } catch {
      setError("Network error while deleting export.");
    } finally {
      setDeleting(false);
    }
  }

  if (exportsList.length === 0) {
    return (
      <EmptyState
        icon={<Archive className="h-5 w-5" aria-hidden="true" />}
        title="No exports yet"
        description="Open any documented project and use the Export tab to generate downloadable Markdown, PDF, or complete ZIP packages."
        action={
          <Link href="/projects">
            <Button>Browse Projects</Button>
          </Link>
        }
      />
    );
  }

  return (
    <div className="space-y-4">
      {error ? <Alert variant="danger">{error}</Alert> : null}

      <div className="flex flex-wrap items-center gap-2">
        {(["all", "markdown", "pdf", "zip"] as const).map((fmt) => (
          <button
            key={fmt}
            type="button"
            onClick={() => setFilterFormat(fmt)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
              filterFormat === fmt
                ? "border-accent bg-accent text-white"
                : "border-border bg-surface text-muted-foreground hover:text-foreground hover:bg-surface-muted"
            }`}
          >
            {fmt === "all" ? `All (${exportsList.length})` : fmt.toUpperCase()}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden">
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-surface-muted border-b border-border text-[11px] uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-3 font-semibold">Project</th>
                  <th className="px-4 py-3 font-semibold">Format</th>
                  <th className="px-4 py-3 font-semibold">Filename</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Size</th>
                  <th className="px-4 py-3 font-semibold">Created</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {visible.map((item) => (
                  <tr key={item.publicId} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-3 font-semibold text-foreground whitespace-nowrap">
                      <Link
                        href={`/projects/${item.projectPublicId}?tab=export`}
                        className="inline-flex items-center gap-1 hover:text-accent transition-colors"
                      >
                        {item.projectName}
                        <ExternalLink className="h-3 w-3 opacity-60" />
                      </Link>
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={formatVariant[item.exportFormat]}>
                        {item.exportFormat.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] text-foreground max-w-xs">
                      <div className="truncate" title={item.filename}>
                        {item.filename}
                      </div>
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
                            href={`/api/projects/${item.projectPublicId}/exports/${item.publicId}/download`}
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
            ? `Permanently delete "${deletingItem.filename}" from your export history?`
            : ""
        }
        confirmLabel="Delete Export"
      />
    </div>
  );
}
