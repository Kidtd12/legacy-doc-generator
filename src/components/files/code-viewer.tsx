"use client";

import {
  Check,
  ChevronRight,
  Copy,
  Download,
  FileCode2,
  Trash2,
  X,
} from "lucide-react";
import { common, createLowlight } from "lowlight";
import { useMemo, useState, type ReactNode } from "react";
import { formatBytes, getDisplayLanguageLabel } from "@/lib/uploads/validator";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { SourceFileItem, SourceFileWithContent } from "@/types/domain";

const lowlight = createLowlight(common);

const LOWLIGHT_LANG_MAP: Record<string, string> = {
  javascript: "javascript",
  jsx: "javascript",
  typescript: "typescript",
  tsx: "typescript",
  python: "python",
  java: "java",
  c: "c",
  cpp: "cpp",
  csharp: "csharp",
  php: "php",
  html: "xml",
  xml: "xml",
  css: "css",
  json: "json",
  sql: "sql",
  markdown: "markdown",
  yaml: "yaml",
  bash: "bash",
};

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

function renderHastNodes(nodes: HastNode[], keyPrefix: string): ReactNode[] {
  return nodes.map((node, index) => {
    const key = `${keyPrefix}-${index}`;
    if (node.type === "text") return node.value ?? "";
    if (node.type === "element" && node.tagName) {
      const className = node.properties?.className?.join(" ");
      return (
        <span key={key} className={className}>
          {node.children ? renderHastNodes(node.children, key) : null}
        </span>
      );
    }
    return null;
  });
}

export function CodePreviewPane({
  tabs,
  activeTabId,
  onSelectTab,
  onCloseTab,
  onDeleteFile,
  activeFile,
  loading,
  error,
}: {
  tabs: SourceFileItem[];
  activeTabId: number | null;
  onSelectTab: (fileId: number) => void;
  onCloseTab: (fileId: number) => void;
  onDeleteFile: (file: SourceFileItem) => void;
  activeFile: SourceFileWithContent | null;
  loading: boolean;
  error: string | null;
}) {
  const [copied, setCopied] = useState(false);

  const lines = useMemo(() => {
    if (!activeFile) return [];
    const rawLines = activeFile.content.split(/\r\n|\r|\n/);
    const hlLang = LOWLIGHT_LANG_MAP[activeFile.language];

    if (!hlLang || activeFile.content.length > 250_000) {
      return rawLines.map((line, i) => ({ num: i + 1, node: line || " " }));
    }

    try {
      const root = lowlight.highlight(hlLang, activeFile.content) as unknown as {
        children: HastNode[];
      };
      const result: ReactNode[][] = [[]];
      function walk(node: HastNode, classes: string[]) {
        if (node.type === "text" && node.value !== undefined) {
          const parts = node.value.split(/\r\n|\r|\n/);
          parts.forEach((part, idx) => {
            if (idx > 0) result.push([]);
            if (part.length > 0) {
              const current = result[result.length - 1];
              current.push(
                classes.length > 0 ? (
                  <span key={`${result.length}-${current.length}`} className={classes.join(" ")}>
                    {part}
                  </span>
                ) : (
                  part
                )
              );
            }
          });
          return;
        }
        if (node.type === "element" && node.children) {
          const nextClasses = node.properties?.className
            ? [...classes, ...node.properties.className]
            : classes;
          for (const child of node.children) walk(child, nextClasses);
        }
      }
      for (const child of root.children) walk(child, []);
      return result.map((nodes, idx) => ({
        num: idx + 1,
        node: nodes.length > 0 ? nodes : " ",
      }));
    } catch {
      return rawLines.map((line, i) => ({
        num: i + 1,
        node: renderHastNodes([{ type: "text", value: line || " " }], `ln-${i}`),
      }));
    }
  }, [activeFile]);

  async function handleCopy() {
    if (!activeFile) return;
    await navigator.clipboard.writeText(activeFile.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownload() {
    if (!activeFile) return;
    const blob = new Blob([activeFile.content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = activeFile.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="flex flex-1 min-w-0 h-full overflow-hidden">
      {/* Center Column: Tabbed Dark IDE Editor */}
      <div className="flex flex-1 min-w-0 flex-col bg-surface overflow-hidden">
        {/* File tabs */}
        <div className="flex items-center overflow-x-auto border-b border-border bg-surface-muted/70 shrink-0 min-h-[38px]">
          {tabs.length === 0 ? (
            <span className="px-4 text-xs text-muted-foreground">No open files</span>
          ) : (
            tabs.map((tab) => {
              const isActive = activeTabId === tab.id;
              return (
                <div
                  key={tab.id}
                  className={cn(
                    "flex h-[38px] items-center gap-2 border-r border-border pl-3.5 pr-1.5 text-xs whitespace-nowrap transition-colors",
                    isActive
                      ? "bg-[#12162b] text-white font-medium border-b-2 border-b-[#6366f1]"
                      : "text-muted-foreground hover:text-foreground hover:bg-surface/60"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelectTab(tab.id)}
                    className="flex items-center gap-1.5 cursor-pointer"
                    title={tab.relativePath}
                  >
                    <FileCode2
                      className={cn(
                        "h-3.5 w-3.5 shrink-0",
                        isActive ? "text-indigo-400" : "text-muted-foreground"
                      )}
                    />
                    <span className="max-w-[140px] truncate">{tab.filename}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onCloseTab(tab.id)}
                    aria-label={`Close ${tab.filename}`}
                    className={cn(
                      "rounded p-0.5 cursor-pointer",
                      isActive
                        ? "text-slate-400 hover:bg-white/10 hover:text-white"
                        : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                    )}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Code surface */}
        {loading ? (
          <div className="flex flex-1 items-center justify-center bg-[#12162b] text-slate-300 text-sm">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-indigo-400 border-t-transparent mr-2" />
            Loading source file...
          </div>
        ) : error ? (
          <div className="flex flex-1 items-center justify-center bg-[#12162b] p-8 text-center">
            <div className="max-w-md space-y-2">
              <p className="text-sm font-semibold text-rose-400">Unable to load source file</p>
              <p className="text-xs text-slate-400">{error}</p>
            </div>
          </div>
        ) : !activeFile ? (
          <div className="flex flex-1 items-center justify-center bg-[#12162b] p-8 text-center">
            <div className="space-y-2 max-w-sm">
              <FileCode2 className="mx-auto h-9 w-9 text-indigo-400/50" />
              <p className="text-sm font-semibold text-slate-200">Select a file to preview</p>
              <p className="text-xs text-slate-400">
                Choose any source file from the Explorer on the left to inspect it with syntax highlighting and line numbers.
              </p>
            </div>
          </div>
        ) : (
          <div className="relative flex-1 overflow-auto code-viewer font-mono text-[12.5px] leading-[1.65]">
            {/* Floating Copy button matching reference */}
            <button
              type="button"
              onClick={handleCopy}
              className="sticky top-3 float-right mr-3 z-10 inline-flex h-7 items-center gap-1.5 rounded-lg border border-white/15 bg-white/10 backdrop-blur px-2.5 text-[11px] font-medium text-slate-100 hover:bg-white/20 transition-colors cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>

            <table className="w-full border-collapse">
              <tbody>
                {lines.map((line) => (
                  <tr key={line.num} className="hover:bg-white/[0.03]">
                    <td
                      aria-hidden="true"
                      className="select-none bg-[var(--hl-gutter)] px-3.5 text-right align-top text-[11.5px] text-[var(--hl-line-num)] w-12 border-r border-white/[0.05]"
                    >
                      {line.num}
                    </td>
                    <td className="whitespace-pre px-4 align-top text-[var(--hl-text)]">
                      {line.node}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Right Column: File Info & Quick Actions matching reference */}
      <aside className="hidden xl:flex w-60 shrink-0 flex-col border-l border-border bg-surface overflow-y-auto">
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-foreground">File Info</h3>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          </div>

          {activeFile ? (
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <dt className="text-muted-foreground">Name</dt>
                <dd className="font-mono font-medium text-foreground text-right truncate max-w-[130px]" title={activeFile.filename}>
                  {activeFile.filename}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Type</dt>
                <dd className="font-medium text-foreground">
                  {getDisplayLanguageLabel(activeFile.language)}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Size</dt>
                <dd className="font-mono text-foreground">{formatBytes(activeFile.sizeBytes)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Lines</dt>
                <dd className="font-mono text-foreground">{activeFile.lineCount}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">Modified</dt>
                <dd className="text-foreground">{formatRelativeDate(activeFile.updatedAt)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-muted-foreground">SHA-256</dt>
                <dd className="font-mono text-[11px] text-muted-foreground" title={activeFile.sha256Hash}>
                  {activeFile.sha256Hash.slice(0, 10)}
                </dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs text-muted-foreground">Select a file to view metadata.</p>
          )}
        </div>

        <div className="p-4 space-y-2">
          <div className="flex items-center justify-between mb-1">
            <h3 className="text-xs font-bold text-foreground">Quick Actions</h3>
            <ChevronRight className="h-3.5 w-3.5 text-muted-foreground" />
          </div>

          <button
            type="button"
            disabled={!activeFile}
            onClick={handleCopy}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-success" />
            ) : (
              <Copy className="h-3.5 w-3.5 text-accent" />
            )}
            <span>{copied ? "Copied to clipboard" : "Copy Code"}</span>
          </button>

          <button
            type="button"
            disabled={!activeFile}
            onClick={handleDownload}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Download className="h-3.5 w-3.5 text-accent" />
            <span>Download File</span>
          </button>

          <button
            type="button"
            disabled={!activeFile}
            onClick={() => activeFile && onDeleteFile(activeFile)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium text-danger hover:bg-rose-500/10 disabled:opacity-40 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete File</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
