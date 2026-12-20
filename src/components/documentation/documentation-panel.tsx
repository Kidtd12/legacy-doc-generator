"use client";

import {
  BookOpen,
  Boxes,
  Braces,
  FileCode2,
  GitFork,
  Globe,
  Layers,
  Link2,
  RefreshCw,
  Search,
  Sparkles,
  Workflow,
} from "lucide-react";
import { useMemo, useState } from "react";
import { MarkdownViewer } from "@/components/documentation/markdown-viewer";
import { MermaidDiagramCard } from "@/components/documentation/mermaid-viewer";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Modal } from "@/components/ui/modal";
import {
  DEFAULT_DOC_SECTIONS,
  type DocSectionSelection,
} from "@/lib/documentation/types";
import { extractHeadingsForToc } from "@/lib/documentation/utils/markdown";
import { cn, formatRelativeDate } from "@/lib/utils";
import type { AnalysisSessionSummary } from "@/types/analysis";
import type {
  DocumentationRunDetail,
  DocumentationRunSummary,
} from "@/types/documentation";

type NavSectionId =
  | "project_overview"
  | "architecture"
  | "file"
  | "function"
  | "class"
  | "api_reference"
  | "dependency_report"
  | "relationships"
  | "diagrams";

const NAV_ITEMS: Array<{ id: NavSectionId; label: string; icon: typeof BookOpen }> = [
  { id: "project_overview", label: "Project Overview", icon: BookOpen },
  { id: "architecture", label: "Architecture", icon: Layers },
  { id: "file", label: "File Documentation", icon: FileCode2 },
  { id: "function", label: "Functions & Methods", icon: Braces },
  { id: "class", label: "Classes & Interfaces", icon: Boxes },
  { id: "api_reference", label: "API Reference", icon: Globe },
  { id: "dependency_report", label: "Dependencies", icon: Link2 },
  { id: "relationships", label: "Relationships", icon: GitFork },
  { id: "diagrams", label: "Diagrams", icon: Workflow },
];

const SECTION_LABELS: Array<{ key: keyof DocSectionSelection; label: string }> = [
  { key: "projectOverview", label: "Project Overview" },
  { key: "architecture", label: "Architecture Summary" },
  { key: "files", label: "File-by-File Documentation" },
  { key: "functions", label: "Functions & Methods" },
  { key: "classes", label: "Classes & Interfaces" },
  { key: "apiReference", label: "API Reference" },
  { key: "dependencies", label: "Dependencies Report" },
  { key: "relationships", label: "Component Relationships" },
  { key: "diagrams", label: "Mermaid Diagrams" },
];

export function DocumentationPanel({
  analysisSessions,
  runs,
  detail,
  generating,
  error,
  onGenerate,
  onSelectRun,
}: {
  analysisSessions: AnalysisSessionSummary[];
  runs: DocumentationRunSummary[];
  detail: DocumentationRunDetail | null;
  generating: boolean;
  error: string | null;
  onGenerate: (opts: {
    analysisSessionId?: string;
    sections: DocSectionSelection;
  }) => void;
  onSelectRun: (runPublicId: string) => void;
}) {
  const usableSessions = useMemo(
    () => analysisSessions.filter((s) => s.status === "completed" || s.status === "partial"),
    [analysisSessions]
  );

  const [navSection, setNavSection] = useState<NavSectionId>("project_overview");
  const [selectedFileDocId, setSelectedFileDocId] = useState<number | null>(null);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [selectedSections, setSelectedSections] = useState<DocSectionSelection>({
    ...DEFAULT_DOC_SECTIONS,
  });

  const matchingDocs = useMemo(() => {
    if (!detail) return [];
    const q = search.trim().toLowerCase();
    return detail.docs.filter((doc) => {
      if (navSection === "diagrams") return false;
      if (doc.scopeType !== navSection) return false;
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.markdownContent.toLowerCase().includes(q)
      );
    });
  }, [detail, navSection, search]);

  const activeDoc = useMemo(() => {
    if (navSection === "diagrams" || matchingDocs.length === 0) return null;
    if (navSection === "file" && selectedFileDocId) {
      return matchingDocs.find((d) => d.id === selectedFileDocId) ?? matchingDocs[0];
    }
    return matchingDocs[0];
  }, [matchingDocs, navSection, selectedFileDocId]);

  const toc = useMemo(
    () => (activeDoc ? extractHeadingsForToc(activeDoc.markdownContent) : []),
    [activeDoc]
  );

  function openGenerateModal() {
    setSelectedSessionId(usableSessions[0]?.publicId ?? "");
    setModalOpen(true);
  }

  function handleConfirmGenerate() {
    setModalOpen(false);
    onGenerate({
      analysisSessionId: selectedSessionId || undefined,
      sections: selectedSections,
    });
  }

  if (!detail && !generating) {
    return (
      <div className="p-4 sm:p-7 max-w-5xl mx-auto w-full space-y-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <EmptyState
          icon={<Sparkles className="h-6 w-6 text-accent" aria-hidden="true" />}
          title="Generate Technical Documentation"
          description={
            usableSessions.length === 0
              ? "Run Phase 4 AST analysis first. Once an analysis session completes, you can generate structured Markdown documentation and Mermaid diagrams."
              : "Transform your stored AST analysis into project overviews, file/function/class references, API docs, and interactive Mermaid diagrams."
          }
          action={
            <Button onClick={openGenerateModal} disabled={usableSessions.length === 0}>
              <Sparkles className="h-4 w-4" />
              Generate Documentation
            </Button>
          }
        />

        <Modal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          title="Generate Documentation"
          description="Select an analysis session and which sections to build."
        >
          <div className="space-y-4">
            {usableSessions.length > 0 ? (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Source Analysis Session
                </label>
                <select
                  value={selectedSessionId}
                  onChange={(e) => setSelectedSessionId(e.target.value)}
                  className="w-full h-10 rounded-xl border border-border-strong bg-surface px-3 text-xs"
                >
                  {usableSessions.map((s) => (
                    <option key={s.publicId} value={s.publicId}>
                      {new Date(s.createdAt).toLocaleString()} — {s.status} ({s.analyzedFiles}/{s.totalFiles} files)
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="space-y-2">
              <p className="text-xs font-semibold text-foreground">Sections to Generate</p>
              <div className="grid sm:grid-cols-2 gap-2">
                {SECTION_LABELS.map((item) => (
                  <label
                    key={item.key}
                    className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs cursor-pointer hover:bg-surface-muted"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSections[item.key]}
                      onChange={(e) =>
                        setSelectedSections((prev) => ({
                          ...prev,
                          [item.key]: e.target.checked,
                        }))
                      }
                      className="accent-accent"
                    />
                    <span>{item.label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleConfirmGenerate}>
                <Sparkles className="h-3.5 w-3.5" />
                Start Generation
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-7 space-y-5 max-w-[1400px] mx-auto w-full">
      {error ? <Alert variant="danger">{error}</Alert> : null}

      {/* Top run overview bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {detail ? (
            <>
              <Badge
                variant={
                  detail.run.status === "completed"
                    ? "success"
                    : detail.run.status === "partial"
                      ? "warning"
                      : "danger"
                }
              >
                {detail.run.status.toUpperCase()}
              </Badge>
              <span className="text-xs text-muted-foreground font-mono">
                {detail.run.docCount} docs • {detail.run.diagramCount} diagrams
              </span>
              <span className="text-xs text-muted-foreground">
                • generated {formatRelativeDate(detail.run.createdAt)}
              </span>
            </>
          ) : null}
          {runs.length > 0 ? (
            <select
              value={detail?.run.publicId ?? ""}
              onChange={(e) => onSelectRun(e.target.value)}
              aria-label="Select documentation version"
              className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium"
            >
              {runs.map((r) => (
                <option key={r.publicId} value={r.publicId}>
                  {new Date(r.createdAt).toLocaleString()} ({r.docCount} docs, {r.diagramCount} diagrams)
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <Button
          size="sm"
          onClick={openGenerateModal}
          loading={generating}
          disabled={usableSessions.length === 0}
        >
          <RefreshCw className={cn("h-3.5 w-3.5", generating && "animate-spin")} />
          {generating ? "Generating..." : "Regenerate Docs"}
        </Button>
      </div>

      {detail?.run.warnings && detail.run.warnings.length > 0 ? (
        <Alert variant="warning">{detail.run.warnings.join(" ")}</Alert>
      ) : null}

      {generating ? (
        <Card className="p-6 text-center space-y-2 border-accent/30">
          <p className="text-sm font-semibold text-foreground">
            Generating Markdown documentation & Mermaid diagrams...
          </p>
          <p className="text-xs text-muted-foreground">
            Reading stored AST structures from MySQL and persisting versioned documentation.
          </p>
        </Card>
      ) : detail ? (
        <div className="grid gap-5 lg:grid-cols-12 items-start">
          {/* Left Navigation Panel */}
          <aside className="lg:col-span-3 space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search docs..."
                aria-label="Search documentation"
                className="h-9 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-accent"
              />
            </div>

            <Card className="p-2 space-y-0.5">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = navSection === item.id;
                const count =
                  item.id === "diagrams"
                    ? detail.diagrams.length
                    : detail.docs.filter((d) => d.scopeType === item.id).length;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setNavSection(item.id)}
                    className={cn(
                      "flex w-full items-center justify-between rounded-lg px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                      active
                        ? "bg-accent-soft text-accent font-semibold"
                        : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                    )}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <span className="text-[10px] font-mono opacity-80">{count}</span>
                  </button>
                );
              })}
            </Card>

            {/* File list when browsing File Documentation */}
            {navSection === "file" && matchingDocs.length > 0 ? (
              <Card className="p-2 max-h-72 overflow-y-auto space-y-0.5">
                {matchingDocs.map((fDoc) => (
                  <button
                    key={fDoc.id}
                    type="button"
                    onClick={() => setSelectedFileDocId(fDoc.id)}
                    className={cn(
                      "block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-[11px] font-mono transition-colors cursor-pointer",
                      activeDoc?.id === fDoc.id
                        ? "bg-accent text-white"
                        : "text-muted-foreground hover:bg-surface-muted hover:text-foreground"
                    )}
                    title={fDoc.title}
                  >
                    {fDoc.title}
                  </button>
                ))}
              </Card>
            ) : null}
          </aside>

          {/* Main Viewer */}
          <div className={cn("space-y-5", toc.length > 0 ? "lg:col-span-7" : "lg:col-span-9")}>
            {navSection === "diagrams" ? (
              detail.diagrams.length === 0 ? (
                <EmptyState
                  icon={<Workflow className="h-5 w-5" />}
                  title="No Mermaid diagrams generated"
                  description="Insufficient static relationship or AST data existed to build diagrams for this run."
                />
              ) : (
                <div className="space-y-5">
                  {detail.diagrams.map((diagram) => (
                    <MermaidDiagramCard key={diagram.id} diagram={diagram} />
                  ))}
                </div>
              )
            ) : !activeDoc ? (
              <EmptyState
                icon={<BookOpen className="h-5 w-5" />}
                title="No document in this section"
                description={
                  search
                    ? "No documentation matched your search query."
                    : "This section was either skipped during generation or had no extracted data."
                }
              />
            ) : (
              <Card>
                <CardContent className="p-6 sm:p-8">
                  <MarkdownViewer content={activeDoc.markdownContent} />
                </CardContent>
              </Card>
            )}
          </div>

          {/* Table of Contents */}
          {navSection !== "diagrams" && toc.length > 0 ? (
            <aside className="hidden lg:block lg:col-span-2 sticky top-20">
              <Card className="p-4 space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  On this page
                </p>
                <ul className="space-y-1.5 text-xs">
                  {toc.map((h) => (
                    <li key={h.id} className={h.level === 3 ? "pl-2.5" : ""}>
                      <a
                        href={`#${h.id}`}
                        className="text-muted-foreground hover:text-accent transition-colors line-clamp-2"
                      >
                        {h.text}
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            </aside>
          ) : null}
        </div>
      ) : null}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Generate Documentation"
        description="Creates a new versioned documentation run from the selected Phase 4 analysis session."
      >
        <div className="space-y-4">
          {usableSessions.length > 0 ? (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-foreground">
                Source Analysis Session
              </label>
              <select
                value={selectedSessionId}
                onChange={(e) => setSelectedSessionId(e.target.value)}
                className="w-full h-10 rounded-xl border border-border-strong bg-surface px-3 text-xs"
              >
                {usableSessions.map((s) => (
                  <option key={s.publicId} value={s.publicId}>
                    {new Date(s.createdAt).toLocaleString()} — {s.status} ({s.analyzedFiles}/{s.totalFiles} files)
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-foreground">Sections to Generate</p>
            <div className="grid sm:grid-cols-2 gap-2">
              {SECTION_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 rounded-lg border border-border bg-background px-3 py-2 text-xs cursor-pointer hover:bg-surface-muted"
                >
                  <input
                    type="checkbox"
                    checked={selectedSections[item.key]}
                    onChange={(e) =>
                      setSelectedSections((prev) => ({
                        ...prev,
                        [item.key]: e.target.checked,
                      }))
                    }
                    className="accent-accent"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-border">
            <Button variant="outline" size="sm" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button size="sm" onClick={handleConfirmGenerate}>
              <Sparkles className="h-3.5 w-3.5" />
              Generate
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
