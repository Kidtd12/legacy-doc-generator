"use client";

import {
  Archive,
  CheckCircle2,
  CloudUpload,
  FileUp,
  FolderUp,
  Info,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from "lucide-react";
import { useRef, useState, type DragEvent, type InputHTMLAttributes } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { UPLOAD_LIMITS, formatBytes } from "@/lib/uploads/validator";
import { cn } from "@/lib/utils";
import type { ApiErrorPayload, UploadResultSummary } from "@/types/domain";

interface SelectedUploadFile {
  file: File;
  relativePath: string;
}

type UploadTab = "files" | "folder" | "zip";

type DirectoryInputProps = InputHTMLAttributes<HTMLInputElement> & {
  webkitdirectory?: string;
  directory?: string;
};

export function UploadSourceModal({
  open,
  onClose,
  projectId,
  projectName,
  onUploaded,
}: {
  open: boolean;
  onClose: () => void;
  projectId: string;
  projectName: string;
  onUploaded: (summary: UploadResultSummary) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const zipInputRef = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const [tab, setTab] = useState<UploadTab>("files");
  const [selected, setSelected] = useState<SelectedUploadFile[]>([]);
  const [duplicateStrategy, setDuplicateStrategy] = useState<"skip" | "replace" | "error">(
    "skip"
  );
  const [dragActive, setDragActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [summary, setSummary] = useState<UploadResultSummary | null>(null);

  function addFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    setErrorMessage(null);
    setSummary(null);
    const additions: SelectedUploadFile[] = [];
    for (let i = 0; i < fileList.length; i++) {
      const f = fileList[i];
      const rel =
        (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      additions.push({ file: f, relativePath: rel });
    }
    setSelected((prev) => {
      const map = new Map<string, SelectedUploadFile>();
      for (const item of prev) map.set(item.relativePath, item);
      for (const item of additions) map.set(item.relativePath, item);
      return Array.from(map.values());
    });
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    event.stopPropagation();
    setDragActive(false);
    addFiles(event.dataTransfer.files);
  }

  function handleCancelUpload() {
    if (xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
      setUploading(false);
      setProgress(0);
      setErrorMessage("Upload cancelled.");
    }
  }

  function handleClose() {
    if (uploading) handleCancelUpload();
    setSelected([]);
    setSummary(null);
    setErrorMessage(null);
    setProgress(0);
    onClose();
  }

  function triggerBrowseForTab() {
    if (tab === "files") fileInputRef.current?.click();
    else if (tab === "folder") folderInputRef.current?.click();
    else zipInputRef.current?.click();
  }

  async function handleStartUpload() {
    if (selected.length === 0) {
      setErrorMessage("Please select at least one file, folder, or ZIP archive.");
      return;
    }

    setUploading(true);
    setProgress(0);
    setErrorMessage(null);
    setSummary(null);

    const formData = new FormData();
    formData.set("duplicateStrategy", duplicateStrategy);
    for (const item of selected) {
      formData.append("files", item.file);
      formData.append("paths", item.relativePath);
    }

    await new Promise<void>((resolve) => {
      const xhr = new XMLHttpRequest();
      xhrRef.current = xhr;
      xhr.open("POST", `/api/projects/${projectId}/files`);

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const pct = Math.min(95, Math.round((event.loaded / event.total) * 100));
          setProgress(pct);
        }
      };

      xhr.onload = () => {
        xhrRef.current = null;
        setUploading(false);
        let json: ({ summary?: UploadResultSummary } & Partial<ApiErrorPayload>) | null = null;
        try {
          json = JSON.parse(xhr.responseText);
        } catch {
          json = null;
        }

        if (xhr.status >= 200 && xhr.status < 300 && json?.summary) {
          setProgress(100);
          setSummary(json.summary);
          setSelected([]);
          onUploaded(json.summary);
        } else {
          setProgress(0);
          setErrorMessage(json?.error?.message ?? "Upload failed. Please check the selected files.");
        }
        resolve();
      };

      xhr.onerror = () => {
        xhrRef.current = null;
        setUploading(false);
        setProgress(0);
        setErrorMessage("Network error occurred during upload.");
        resolve();
      };

      xhr.onabort = () => {
        xhrRef.current = null;
        resolve();
      };

      xhr.send(formData);
    });
  }

  const totalSelectedBytes = selected.reduce((sum, item) => sum + item.file.size, 0);
  const folderInputProps: DirectoryInputProps = {
    type: "file",
    multiple: true,
    webkitdirectory: "",
    directory: "",
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Upload Source Code"
      description={`Add files to "${projectName}". Stored privately as validated UTF-8 text.`}
      className="max-w-xl"
    >
      <div className="space-y-4">
        {/* Segmented tabs matching reference */}
        <div className="flex border-b border-border">
          {(
            [
              { id: "files", label: "Files", icon: FileUp },
              { id: "folder", label: "Folder", icon: FolderUp },
              { id: "zip", label: "ZIP Archive", icon: Archive },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={uploading}
                onClick={() => setTab(item.id)}
                className={cn(
                  "flex-1 inline-flex items-center justify-center gap-2 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer",
                  active
                    ? "border-accent text-accent"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {item.label}
              </button>
            );
          })}
        </div>

        {errorMessage ? <Alert variant="danger">{errorMessage}</Alert> : null}

        {/* Crisp indigo-tinted dropzone matching reference */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={cn(
            "rounded-2xl border-2 border-dashed p-7 text-center transition-all",
            dragActive
              ? "border-accent bg-accent-soft scale-[1.01]"
              : "border-indigo-300/70 dark:border-indigo-500/30 bg-indigo-50/40 dark:bg-indigo-950/20"
          )}
        >
          <div className="mx-auto mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl bg-white dark:bg-surface border border-indigo-100 dark:border-indigo-500/20 text-accent shadow-sm">
            <CloudUpload className="h-7 w-7" aria-hidden="true" />
          </div>
          <p className="text-sm font-semibold text-foreground">
            {tab === "zip"
              ? "Drag and drop a ZIP archive here"
              : tab === "folder"
                ? "Select a project folder to preserve its structure"
                : "Drag and drop files here"}
          </p>
          <p className="mt-0.5 text-xs text-accent font-medium">
            or click below to browse
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <Button size="sm" disabled={uploading} onClick={triggerBrowseForTab}>
              {tab === "zip" ? (
                <>
                  <Archive className="h-3.5 w-3.5" />
                  Browse ZIP
                </>
              ) : tab === "folder" ? (
                <>
                  <FolderUp className="h-3.5 w-3.5" />
                  Browse Folder
                </>
              ) : (
                <>
                  <FileUp className="h-3.5 w-3.5" />
                  Browse Files
                </>
              )}
            </Button>
            {tab === "files" ? (
              <Button
                variant="outline"
                size="sm"
                disabled={uploading}
                onClick={() => folderInputRef.current?.click()}
              >
                <FolderUp className="h-3.5 w-3.5" />
                Browse Folder
              </Button>
            ) : null}
          </div>

          <p className="mt-4 text-[11px] text-muted-foreground">
            <span className="text-success font-medium">✓</span> Max file:{" "}
            {formatBytes(UPLOAD_LIMITS.MAX_SINGLE_FILE_BYTES)} • Max ZIP:{" "}
            {formatBytes(UPLOAD_LIMITS.MAX_ZIP_UPLOAD_BYTES)} • Allowed:{" "}
            <span className="font-mono">.js, .ts, .tsx, .py, .java, .cpp, .sql, .md</span>
          </p>

          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={folderInputRef}
            {...folderInputProps}
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <input
            ref={zipInputRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={(e) => {
              addFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        {/* Duplicate handling row */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-background px-3.5 py-2.5 text-xs">
          <span className="font-medium text-foreground">Duplicate paths:</span>
          <div className="flex items-center gap-3">
            {(
              [
                { value: "skip", label: "Skip" },
                { value: "replace", label: "Replace" },
                { value: "error", label: "Reject" },
              ] as const
            ).map((option) => (
              <label
                key={option.value}
                className="inline-flex items-center gap-1.5 cursor-pointer text-muted-foreground hover:text-foreground"
              >
                <input
                  type="radio"
                  name="duplicateStrategy"
                  value={option.value}
                  checked={duplicateStrategy === option.value}
                  onChange={() => setDuplicateStrategy(option.value)}
                  disabled={uploading}
                  className="accent-accent"
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Active upload progress bar row matching reference */}
        {selected.length > 0 || uploading ? (
          <div className="rounded-xl border border-border bg-surface p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                  <Archive className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-foreground">
                    {selected.length === 1
                      ? selected[0].relativePath
                      : `${selected.length} items queued`}
                  </p>
                  <p className="text-[11px] text-muted-foreground font-mono">
                    {formatBytes(totalSelectedBytes)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {uploading ? (
                  <span className="text-xs font-mono font-semibold text-accent">{progress}%</span>
                ) : null}
                <button
                  type="button"
                  onClick={uploading ? handleCancelUpload : () => setSelected([])}
                  aria-label={uploading ? "Cancel upload" : "Clear selected files"}
                  className="rounded-md p-1 text-muted-foreground hover:bg-surface-muted hover:text-danger cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            {uploading ? (
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full btn-gradient transition-all duration-200"
                  style={{ width: `${progress}%` }}
                />
              </div>
            ) : selected.length > 1 ? (
              <ul className="max-h-24 overflow-y-auto divide-y divide-border text-[11px] font-mono text-muted-foreground rounded-lg border border-border bg-background">
                {selected.slice(0, 30).map((item) => (
                  <li key={item.relativePath} className="px-2.5 py-1 flex justify-between gap-2">
                    <span className="truncate text-foreground">{item.relativePath}</span>
                    <span className="shrink-0">{formatBytes(item.file.size)}</span>
                  </li>
                ))}
                {selected.length > 30 ? (
                  <li className="px-2.5 py-1">...and {selected.length - 30} more</li>
                ) : null}
              </ul>
            ) : null}
          </div>
        ) : null}

        {/* Upload result summary */}
        {summary ? (
          <div className="space-y-2.5 rounded-xl border border-border bg-background p-3.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">
                <CheckCircle2 className="h-3 w-3" />
                {summary.uploaded.length} uploaded
              </Badge>
              {summary.replaced.length > 0 ? (
                <Badge variant="info">{summary.replaced.length} replaced</Badge>
              ) : null}
              {summary.skipped.length > 0 ? (
                <Badge variant="warning">
                  <Info className="h-3 w-3" />
                  {summary.skipped.length} skipped
                </Badge>
              ) : null}
              {summary.ignored.length > 0 ? (
                <Badge variant="neutral">{summary.ignored.length} ignored</Badge>
              ) : null}
              {summary.rejected.length > 0 ? (
                <Badge variant="danger">
                  <XCircle className="h-3 w-3" />
                  {summary.rejected.length} rejected
                </Badge>
              ) : null}
            </div>
            {summary.rejected.length > 0 ? (
              <div className="space-y-1">
                <p className="flex items-center gap-1.5 font-semibold text-danger">
                  <ShieldAlert className="h-3.5 w-3.5" />
                  Rejected files
                </p>
                <ul className="max-h-24 overflow-y-auto rounded-lg border border-rose-500/25 bg-rose-500/5 divide-y divide-rose-500/15 font-mono">
                  {summary.rejected.map((r, i) => (
                    <li key={`${r.path}-${i}`} className="px-2.5 py-1.5">
                      <span className="block truncate text-foreground">{r.path}</span>
                      <span className="text-[11px] text-danger">{r.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2.5 border-t border-border pt-3">
          <Button variant="outline" size="sm" onClick={handleClose} disabled={uploading}>
            {summary ? "Done" : "Close"}
          </Button>
          {!uploading && selected.length > 0 ? (
            <Button size="sm" onClick={handleStartUpload}>
              <Upload className="h-3.5 w-3.5" />
              Upload {selected.length} item{selected.length === 1 ? "" : "s"}
            </Button>
          ) : null}
        </div>
      </div>
    </Modal>
  );
}
