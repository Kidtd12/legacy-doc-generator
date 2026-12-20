"use client";

import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  FileCode2,
  FileJson,
  FileText,
  Folder,
  FolderOpen,
  Search,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { formatBytes } from "@/lib/uploads/validator";
import { cn } from "@/lib/utils";
import type { SourceFileItem } from "@/types/domain";

interface TreeNode {
  name: string;
  path: string;
  kind: "folder" | "file";
  children: TreeNode[];
  file?: SourceFileItem;
}

function buildFileTree(files: SourceFileItem[]): TreeNode[] {
  const root: TreeNode = { name: "", path: "", kind: "folder", children: [] };

  for (const file of files) {
    const parts = file.relativePath.split("/").filter(Boolean);
    let current = root;
    let runningPath = "";

    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      runningPath = runningPath ? `${runningPath}/${part}` : part;
      const isFile = i === parts.length - 1;

      if (isFile) {
        current.children.push({
          name: part,
          path: file.relativePath,
          kind: "file",
          children: [],
          file,
        });
      } else {
        let folder = current.children.find(
          (child) => child.kind === "folder" && child.name === part
        );
        if (!folder) {
          folder = { name: part, path: runningPath, kind: "folder", children: [] };
          current.children.push(folder);
        }
        current = folder;
      }
    }
  }

  function sortNodes(nodes: TreeNode[]): TreeNode[] {
    nodes.sort((a, b) => {
      if (a.kind !== b.kind) return a.kind === "folder" ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
    for (const node of nodes) {
      if (node.kind === "folder") sortNodes(node.children);
    }
    return nodes;
  }

  return sortNodes(root.children);
}

function FileIcon({ language }: { language: string }) {
  if (language === "json") {
    return <FileJson className="h-3.5 w-3.5 text-amber-500 shrink-0" aria-hidden="true" />;
  }
  if (language === "markdown" || language === "plaintext") {
    return <FileText className="h-3.5 w-3.5 text-slate-400 shrink-0" aria-hidden="true" />;
  }
  const colorMap: Record<string, string> = {
    typescript: "text-blue-500",
    tsx: "text-sky-500",
    javascript: "text-amber-400",
    jsx: "text-yellow-500",
    python: "text-emerald-500",
    java: "text-orange-500",
    csharp: "text-violet-500",
    php: "text-indigo-400",
    css: "text-pink-500",
    html: "text-orange-600",
    sql: "text-cyan-500",
  };
  return (
    <FileCode2
      className={cn("h-3.5 w-3.5 shrink-0", colorMap[language] ?? "text-muted-foreground")}
      aria-hidden="true"
    />
  );
}

export function FileExplorerTree({
  files,
  activeFileId,
  onSelectFile,
  onDeleteFile,
}: {
  files: SourceFileItem[];
  activeFileId: number | null;
  onSelectFile: (file: SourceFileItem) => void;
  onDeleteFile: (file: SourceFileItem) => void;
}) {
  const [search, setSearch] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  const filteredFiles = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return files;
    return files.filter((f) => f.relativePath.toLowerCase().includes(q));
  }, [files, search]);

  const tree = useMemo(() => buildFileTree(filteredFiles), [filteredFiles]);

  const allFolderPaths = useMemo(() => {
    const paths: string[] = [];
    function collect(nodes: TreeNode[]) {
      for (const n of nodes) {
        if (n.kind === "folder") {
          paths.push(n.path);
          collect(n.children);
        }
      }
    }
    collect(tree);
    return paths;
  }, [tree]);

  function toggleFolder(folderPath: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(folderPath)) next.delete(folderPath);
      else next.add(folderPath);
      return next;
    });
  }

  function collapseAll() {
    setCollapsed(new Set(allFolderPaths));
  }

  const isSearching = search.trim().length > 0;

  function renderNode(node: TreeNode, depth: number) {
    if (node.kind === "folder") {
      const isExpanded = isSearching || !collapsed.has(node.path);
      return (
        <div key={`dir:${node.path}`}>
          <button
            type="button"
            onClick={() => toggleFolder(node.path)}
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
            className="flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-xs font-medium text-foreground/90 hover:bg-surface-muted transition-colors cursor-pointer"
          >
            {isExpanded ? (
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            )}
            {isExpanded ? (
              <FolderOpen className="h-3.5 w-3.5 text-accent shrink-0" />
            ) : (
              <Folder className="h-3.5 w-3.5 text-accent/80 shrink-0" />
            )}
            <span className="truncate">{node.name}</span>
          </button>
          {isExpanded ? <div>{node.children.map((c) => renderNode(c, depth + 1))}</div> : null}
        </div>
      );
    }

    const file = node.file!;
    const isActive = activeFileId === file.id;

    return (
      <div
        key={`file:${file.id}`}
        style={{ paddingLeft: `${depth * 14 + 22}px` }}
        className={cn(
          "group flex items-center justify-between gap-1 rounded-md py-1 pr-1.5 text-xs transition-colors",
          isActive
            ? "bg-accent-soft text-accent font-medium"
            : "text-foreground/85 hover:bg-surface-muted"
        )}
      >
        <button
          type="button"
          onClick={() => onSelectFile(file)}
          title={file.relativePath}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left cursor-pointer"
        >
          <FileIcon language={file.language} />
          <span className="truncate">{node.name}</span>
        </button>
        <span className="hidden xl:inline text-[10px] font-mono text-muted-foreground shrink-0 group-hover:hidden">
          {formatBytes(file.sizeBytes)}
        </span>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteFile(file);
          }}
          title={`Delete ${file.relativePath}`}
          aria-label={`Delete ${file.relativePath}`}
          className="hidden group-hover:inline-flex rounded p-0.5 text-muted-foreground hover:bg-rose-500/15 hover:text-danger shrink-0 cursor-pointer"
        >
          <Trash2 className="h-3 w-3" />
        </button>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="p-2 border-b border-border shrink-0 flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search files..."
            aria-label="Filter uploaded files"
            className="h-8 w-full rounded-lg border border-border bg-background pl-8 pr-2 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-accent"
          />
        </div>
        {allFolderPaths.length > 0 ? (
          <button
            type="button"
            onClick={collapsed.size === allFolderPaths.length ? () => setCollapsed(new Set()) : collapseAll}
            title={collapsed.size === allFolderPaths.length ? "Expand all folders" : "Collapse all folders"}
            className="rounded-lg p-1.5 text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer shrink-0"
          >
            <ChevronsDownUp className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
        {tree.length === 0 ? (
          <p className="px-3 py-6 text-center text-xs text-muted-foreground">
            {isSearching ? "No matching files." : "No source files uploaded yet."}
          </p>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>
    </div>
  );
}
