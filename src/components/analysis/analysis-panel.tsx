"use client";

import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  Braces,
  CheckCircle2,
  GitFork,
  Globe,
  Link2,
  Play,
  RefreshCw,
  Search,
  Sparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { cn, formatRelativeDate } from "@/lib/utils";
import type {
  AnalysisSessionDetail,
  AnalysisSessionStatus,
  AnalysisSessionSummary,
} from "@/types/analysis";

type AnalysisTab =
  | "overview"
  | "functions"
  | "classes"
  | "dependencies"
  | "api_endpoints"
  | "relationships"
  | "errors";

const sessionStatusVariant: Record<
  AnalysisSessionStatus,
  "neutral" | "info" | "warning" | "success" | "danger"
> = {
  queued: "neutral",
  running: "info",
  completed: "success",
  partial: "warning",
  failed: "danger",
};

const methodBadgeClass: Record<string, string> = {
  GET: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25",
  POST: "bg-sky-500/12 text-sky-700 dark:text-sky-300 border-sky-500/25",
  PUT: "bg-amber-500/12 text-amber-700 dark:text-amber-300 border-amber-500/25",
  PATCH: "bg-violet-500/12 text-violet-700 dark:text-violet-300 border-violet-500/25",
  DELETE: "bg-rose-500/12 text-rose-700 dark:text-rose-300 border-rose-500/25",
};

const depBadgeVariant: Record<string, "info" | "success" | "neutral" | "warning"> = {
  internal: "info",
  external: "success",
  builtin: "neutral",
  unresolved: "warning",
};

export function AnalysisPanel({
  projectId,
  fileCount,
  sessions,
  detail,
  analyzing,
  error,
  onRunAnalysis,
  onSelectSession,
}: {
  projectId: string;
  fileCount: number;
  sessions: AnalysisSessionSummary[];
  detail: AnalysisSessionDetail | null;
  analyzing: boolean;
  error: string | null;
  onRunAnalysis: () => void;
  onSelectSession: (sessionPublicId: string) => void;
}) {
  const [subTab, setSubTab] = useState<AnalysisTab>("overview");
  const [fnSearch, setFnSearch] = useState("");
  const [fnFilter, setFnFilter] = useState<"all" | "exported" | "async" | "method">("all");
  const [depFilter, setDepFilter] = useState<string>("all");
  const [relFilter, setRelFilter] = useState<string>("all");

  const functionsAndMethods = useMemo(() => {
    if (!detail) return [];
    return detail.components.filter((c) =>
      ["function", "arrow_function", "function_expression", "method", "constructor"].includes(
        c.componentType
      )
    );
  }, [detail]);

  const filteredFunctions = useMemo(() => {
    const q = fnSearch.trim().toLowerCase();
    return functionsAndMethods.filter((fn) => {
      if (fnFilter === "exported" && !fn.isExported) return false;
      if (fnFilter === "async" && !fn.isAsync) return false;
      if (fnFilter === "method" && fn.componentType !== "method" && fn.componentType !== "constructor")
        return false;
      if (q && !fn.name.toLowerCase().includes(q) && !fn.filePath.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [fnFilter, fnSearch, functionsAndMethods]);

  const classesList = useMemo(() => {
    if (!detail) return [];
    return detail.components.filter((c) => c.componentType === "class");
  }, [detail]);

  const otherTypesList = useMemo(() => {
    if (!detail) return [];
    return detail.components.filter((c) =>
      ["interface", "type_alias", "enum", "namespace"].includes(c.componentType)
    );
  }, [detail]);

  const classChildrenMap = useMemo(() => {
    const map = new Map<number, { props: typeof classesList; methods: typeof classesList }>();
    if (!detail) return map;
    for (const c of detail.components) {
      if (!c.parentComponentId) continue;
      const entry = map.get(c.parentComponentId) ?? { props: [], methods: [] };
      if (c.componentType === "property") entry.props.push(c);
      else if (c.componentType === "method" || c.componentType === "constructor") {
        entry.methods.push(c);
      }
      map.set(c.parentComponentId, entry);
    }
    return map;
  }, [detail]);

  const filteredDeps = useMemo(() => {
    if (!detail) return [];
    if (depFilter === "all") return detail.dependencies;
    return detail.dependencies.filter((d) => d.resolvedType === depFilter);
  }, [depFilter, detail]);

  const filteredRels = useMemo(() => {
    if (!detail) return [];
    if (relFilter === "all") return detail.relationships;
    return detail.relationships.filter((r) => r.relationshipType === relFilter);
  }, [detail, relFilter]);

  if (!detail && !analyzing) {
    return (
      <div className="p-4 sm:p-7 max-w-5xl mx-auto w-full space-y-4">
        {error ? <Alert variant="danger">{error}</Alert> : null}
        <EmptyState
          icon={<Sparkles className="h-6 w-6 text-accent" aria-hidden="true" />}
          title="Ready for Static AST Analysis"
          description={
            fileCount === 0
              ? "Upload JavaScript, TypeScript, JSX, or TSX files first, then run AST analysis to extract functions, classes, dependencies, API endpoints, and relationships."
              : `Run Babel AST analysis across all ${fileCount} uploaded file(s) without executing any code. Results are saved directly to MySQL.`
          }
          action={
            <Button onClick={onRunAnalysis} disabled={fileCount === 0 || analyzing}>
              <Play className="h-4 w-4" />
              Analyze Project
            </Button>
          }
        />
      </div>
    );
  }

  const m = detail?.session.metrics;

  const subTabs: Array<{ id: AnalysisTab; label: string; count?: number }> = [
    { id: "overview", label: "Overview" },
    { id: "functions", label: "Functions", count: m ? m.functionsCount + m.methodsCount : 0 },
    {
      id: "classes",
      label: "Classes & Types",
      count: m
        ? m.classesCount + m.interfacesCount + m.enumsCount + m.typeAliasesCount + m.namespacesCount
        : 0,
    },
    { id: "dependencies", label: "Dependencies", count: m?.dependenciesCount ?? 0 },
    { id: "api_endpoints", label: "API Endpoints", count: m?.apiEndpointsCount ?? 0 },
    { id: "relationships", label: "Relationships", count: m?.relationshipsCount ?? 0 },
    { id: "errors", label: "Errors", count: detail?.errors.length ?? 0 },
  ];

  return (
    <div className="p-4 sm:p-7 space-y-6 max-w-[1360px] mx-auto w-full" data-project-id={projectId}>
      {error ? <Alert variant="danger">{error}</Alert> : null}

      {/* Top session control bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          {detail ? (
            <Badge variant={sessionStatusVariant[detail.session.status]}>
              {detail.session.status.toUpperCase()}
            </Badge>
          ) : null}
          {sessions.length > 0 ? (
            <select
              value={detail?.session.publicId ?? ""}
              onChange={(e) => onSelectSession(e.target.value)}
              aria-label="Select analysis session"
              className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-foreground focus:outline-none focus:ring-2 focus:ring-accent"
            >
              {sessions.map((s) => (
                <option key={s.publicId} value={s.publicId}>
                  {new Date(s.createdAt).toLocaleString()} — {s.status} ({s.analyzedFiles}/{s.totalFiles} files)
                </option>
              ))}
            </select>
          ) : null}
          {detail?.session.completedAt ? (
            <span className="text-xs text-muted-foreground">
              Completed {formatRelativeDate(detail.session.completedAt)}
            </span>
          ) : null}
        </div>

        <Button size="sm" onClick={onRunAnalysis} loading={analyzing} disabled={fileCount === 0}>
          <RefreshCw className={cn("h-3.5 w-3.5", analyzing && "animate-spin")} />
          {analyzing ? "Analyzing AST..." : "Re-run Analysis"}
        </Button>
      </div>

      {/* Analyzing progress bar */}
      {analyzing ? (
        <Card className="p-5 space-y-2.5 border-accent/40">
          <div className="flex items-center justify-between text-xs font-medium">
            <span className="text-foreground">
              Parsing {fileCount} source file(s) into Abstract Syntax Trees and storing results in MySQL...
            </span>
            <span className="text-accent font-mono">Running</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-surface-muted">
            <div className="h-full w-2/3 animate-pulse rounded-full btn-gradient" />
          </div>
        </Card>
      ) : null}

      {detail && m ? (
        <>
          {/* Sub-tabs */}
          <div className="flex items-center gap-1 overflow-x-auto border-b border-border">
            {subTabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 border-b-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer",
                  subTab === t.id
                    ? "border-accent text-accent"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{t.label}</span>
                {t.count !== undefined ? (
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-mono",
                      subTab === t.id
                        ? "bg-accent-soft text-accent"
                        : t.id === "errors" && t.count > 0
                          ? "bg-rose-500/15 text-danger"
                          : "bg-surface-muted text-muted-foreground"
                    )}
                  >
                    {t.count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>

          {/* 1. Overview */}
          {subTab === "overview" ? (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: "Files Analyzed", value: `${m.analyzedFiles + m.partialFiles} / ${m.totalFiles}`, icon: CheckCircle2, color: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400" },
                { label: "Functions Detected", value: m.functionsCount, icon: Braces, color: "bg-indigo-500/12 text-indigo-600 dark:text-indigo-400" },
                { label: "Methods Detected", value: m.methodsCount, icon: Braces, color: "bg-sky-500/12 text-sky-600 dark:text-sky-400" },
                { label: "Classes Detected", value: m.classesCount, icon: Boxes, color: "bg-violet-500/12 text-violet-600 dark:text-violet-400" },
                { label: "Interfaces Detected", value: m.interfacesCount, icon: Boxes, color: "bg-cyan-500/12 text-cyan-600 dark:text-cyan-400" },
                { label: "Dependencies", value: m.dependenciesCount, icon: Link2, color: "bg-amber-500/12 text-amber-600 dark:text-amber-400" },
                { label: "API Endpoints", value: m.apiEndpointsCount, icon: Globe, color: "bg-teal-500/12 text-teal-600 dark:text-teal-400" },
                { label: "Diagnostics / Errors", value: m.errorsCount, icon: AlertTriangle, color: m.errorsCount > 0 ? "bg-rose-500/12 text-rose-600 dark:text-rose-400" : "bg-surface-muted text-muted-foreground" },
              ].map((stat) => {
                const Icon = stat.icon;
                return (
                  <Card key={stat.label}>
                    <CardContent className="p-5 flex items-start justify-between gap-3">
                      <div>
                        <p className="text-xs font-medium text-muted-foreground">{stat.label}</p>
                        <p className="mt-1 text-2xl font-bold tabular-nums">{stat.value}</p>
                      </div>
                      <div className={cn("flex h-10 w-10 items-center justify-center rounded-xl", stat.color)}>
                        <Icon className="h-5 w-5" />
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          ) : subTab === "functions" ? (
            /* 2. Functions & Methods */
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="search"
                    value={fnSearch}
                    onChange={(e) => setFnSearch(e.target.value)}
                    placeholder="Search function name or file..."
                    className="h-9 w-full rounded-xl border border-border bg-surface pl-9 pr-3 text-xs focus:outline-none focus:ring-2 focus:ring-accent"
                  />
                </div>
                <select
                  value={fnFilter}
                  onChange={(e) => setFnFilter(e.target.value as typeof fnFilter)}
                  className="h-9 rounded-xl border border-border bg-surface px-3 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-accent"
                >
                  <option value="all">All functions & methods</option>
                  <option value="exported">Exported only</option>
                  <option value="async">Async only</option>
                  <option value="method">Class methods only</option>
                </select>
              </div>

              {filteredFunctions.length === 0 ? (
                <EmptyState
                  icon={<Braces className="h-5 w-5" />}
                  title="No matching functions"
                  description="No functions or methods matched the current filter."
                />
              ) : (
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Name & Kind</th>
                          <th className="px-4 py-3">Parameters</th>
                          <th className="px-4 py-3">Return Type</th>
                          <th className="px-4 py-3">File & Lines</th>
                          <th className="px-4 py-3">Flags</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredFunctions.map((fn) => (
                          <tr key={fn.id} className="hover:bg-surface-muted/40">
                            <td className="px-4 py-3">
                              <div className="font-mono font-semibold text-foreground">{fn.name}</div>
                              <div className="text-[10px] text-muted-foreground font-mono">
                                {fn.componentType}
                                {fn.nestingPath.length > 0 ? ` • in ${fn.nestingPath.join(".")}` : ""}
                              </div>
                            </td>
                            <td className="px-4 py-3 font-mono text-muted-foreground max-w-xs truncate">
                              {fn.parameters.length === 0
                                ? "()"
                                : `(${fn.parameters.map((p) => `${p.name}${p.type ? `: ${p.type}` : ""}`).join(", ")})`}
                            </td>
                            <td className="px-4 py-3 font-mono text-accent">
                              {fn.returnType ?? "—"}
                            </td>
                            <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                              {fn.filePath}:{fn.startLine}-{fn.endLine}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex flex-wrap gap-1">
                                {fn.isExported ? <Badge variant="success">exported</Badge> : null}
                                {fn.isAsync ? <Badge variant="info">async</Badge> : null}
                                {fn.isGenerator ? <Badge variant="warning">generator</Badge> : null}
                                {fn.isStatic ? <Badge variant="neutral">static</Badge> : null}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          ) : subTab === "classes" ? (
            /* 3. Classes & Types */
            <div className="space-y-5">
              {classesList.length === 0 && otherTypesList.length === 0 ? (
                <EmptyState
                  icon={<Boxes className="h-5 w-5" />}
                  title="No classes or types detected"
                  description="No class, interface, enum, type alias, or namespace declarations were found."
                />
              ) : (
                <>
                  {classesList.map((cls) => {
                    const members = classChildrenMap.get(cls.id) ?? { props: [], methods: [] };
                    return (
                      <Card key={cls.id}>
                        <CardContent className="p-5 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-mono text-base font-bold text-foreground">
                                  {cls.name}
                                </span>
                                <Badge variant="info">class</Badge>
                                {cls.isAbstract ? <Badge variant="warning">abstract</Badge> : null}
                                {cls.isExported ? <Badge variant="success">exported</Badge> : null}
                              </div>
                              <p className="mt-1 text-xs font-mono text-muted-foreground">
                                {cls.filePath}:{cls.startLine}-{cls.endLine}
                                {cls.extendsName ? ` • extends ${cls.extendsName}` : ""}
                                {cls.implementsNames.length > 0
                                  ? ` • implements ${cls.implementsNames.join(", ")}`
                                  : ""}
                              </p>
                            </div>
                          </div>

                          <div className="grid gap-4 md:grid-cols-2 border-t border-border pt-3 text-xs">
                            <div>
                              <p className="font-semibold text-foreground mb-1.5">
                                Properties ({members.props.length})
                              </p>
                              {members.props.length === 0 ? (
                                <p className="text-muted-foreground">None</p>
                              ) : (
                                <ul className="space-y-1 font-mono text-[11.5px]">
                                  {members.props.map((p) => (
                                    <li key={p.id} className="text-muted-foreground">
                                      <span className="text-accent">{p.visibility}</span>{" "}
                                      <span className="text-foreground">{p.name}</span>
                                      {p.returnType ? `: ${p.returnType}` : ""}
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                            <div>
                              <p className="font-semibold text-foreground mb-1.5">
                                Methods ({members.methods.length})
                              </p>
                              {members.methods.length === 0 ? (
                                <p className="text-muted-foreground">None</p>
                              ) : (
                                <ul className="space-y-1 font-mono text-[11.5px]">
                                  {members.methods.map((mt) => (
                                    <li key={mt.id} className="text-muted-foreground truncate">
                                      <span className="text-accent">{mt.visibility}</span>{" "}
                                      <span className="text-foreground">
                                        {mt.signature ?? mt.name}
                                      </span>
                                    </li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}

                  {otherTypesList.length > 0 ? (
                    <Card className="overflow-hidden">
                      <div className="px-5 py-3 border-b border-border bg-surface-muted/50 text-xs font-bold">
                        Interfaces, Type Aliases, Enums & Namespaces ({otherTypesList.length})
                      </div>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs text-left">
                          <tbody className="divide-y divide-border font-mono">
                            {otherTypesList.map((item) => (
                              <tr key={item.id}>
                                <td className="px-4 py-2.5 font-semibold text-foreground">
                                  {item.name}
                                </td>
                                <td className="px-4 py-2.5">
                                  <Badge variant="neutral">{item.componentType}</Badge>
                                </td>
                                <td className="px-4 py-2.5 text-muted-foreground max-w-md truncate">
                                  {item.signature ?? "—"}
                                </td>
                                <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">
                                  {item.filePath}:{item.startLine}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </Card>
                  ) : null}
                </>
              )}
            </div>
          ) : subTab === "dependencies" ? (
            /* 4. Dependencies */
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {["all", "internal", "external", "builtin", "unresolved"].map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => setDepFilter(kind)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-medium capitalize cursor-pointer transition-colors",
                      depFilter === kind
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {kind}
                  </button>
                ))}
              </div>
              {filteredDeps.length === 0 ? (
                <EmptyState
                  icon={<Link2 className="h-5 w-5" />}
                  title="No dependencies found"
                  description="No imports or requires matched this classification."
                />
              ) : (
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                        <tr>
                          <th className="px-4 py-3">Module / Specifier</th>
                          <th className="px-4 py-3">Type</th>
                          <th className="px-4 py-3">Importing File</th>
                          <th className="px-4 py-3">Symbols</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border font-mono">
                        {filteredDeps.map((d) => (
                          <tr key={d.id} className="hover:bg-surface-muted/40">
                            <td className="px-4 py-2.5 font-semibold text-foreground">
                              {d.sourceSpecifier}
                              {d.targetFilePath ? (
                                <span className="block text-[10px] font-normal text-muted-foreground">
                                  → {d.targetFilePath}
                                </span>
                              ) : null}
                            </td>
                            <td className="px-4 py-2.5">
                              <Badge variant={depBadgeVariant[d.resolvedType]}>
                                {d.resolvedType}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground whitespace-nowrap">
                              {d.sourceFilePath}:{d.lineNumber}
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground max-w-xs truncate">
                              {d.importedSymbols.map((s) => s.local).join(", ") || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          ) : subTab === "api_endpoints" ? (
            /* 5. API Endpoints */
            detail.apiEndpoints.length === 0 ? (
              <EmptyState
                icon={<Globe className="h-5 w-5" />}
                title="No API endpoints detected"
                description="No Next.js App Router route handlers or Express route definitions were found in this project."
              />
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3">Method</th>
                        <th className="px-4 py-3">Route Path</th>
                        <th className="px-4 py-3">Handler & Middleware</th>
                        <th className="px-4 py-3">Framework</th>
                        <th className="px-4 py-3">Source Location</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border font-mono">
                      {detail.apiEndpoints.map((ep) => (
                        <tr key={ep.id} className="hover:bg-surface-muted/40">
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                "inline-flex rounded-md border px-2 py-0.5 text-[11px] font-bold",
                                methodBadgeClass[ep.httpMethod] ?? "bg-surface-muted text-foreground border-border"
                              )}
                            >
                              {ep.httpMethod}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-semibold text-foreground">
                            {ep.routePath}
                            {ep.isDynamic ? (
                              <Badge variant="warning" className="ml-2">
                                dynamic
                              </Badge>
                            ) : null}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground">
                            {ep.handlerName ?? "—"}
                            {ep.middlewares.length > 0 ? (
                              <span className="block text-[10px]">
                                mw: {ep.middlewares.join(" → ")}
                              </span>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant="neutral">{ep.framework}</Badge>
                          </td>
                          <td className="px-4 py-3 text-muted-foreground whitespace-nowrap">
                            {ep.filePath}:{ep.startLine}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          ) : subTab === "relationships" ? (
            /* 6. Relationships */
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {["all", "CALLS", "IMPORTS", "EXTENDS", "IMPLEMENTS", "USES", "CONTAINS"].map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setRelFilter(type)}
                    className={cn(
                      "rounded-lg border px-3 py-1.5 text-xs font-mono font-medium cursor-pointer transition-colors",
                      relFilter === type
                        ? "border-accent bg-accent-soft text-accent"
                        : "border-border bg-surface text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {type}
                  </button>
                ))}
              </div>
              {filteredRels.length === 0 ? (
                <EmptyState
                  icon={<GitFork className="h-5 w-5" />}
                  title="No relationships found"
                  description="No static component relationships matched this filter."
                />
              ) : (
                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left font-mono">
                      <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider font-sans">
                        <tr>
                          <th className="px-4 py-3">Source</th>
                          <th className="px-4 py-3">Relation</th>
                          <th className="px-4 py-3">Target</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Line</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredRels.map((r) => (
                          <tr key={r.id} className="hover:bg-surface-muted/40">
                            <td className="px-4 py-2.5 text-foreground font-medium">
                              {r.sourceName}
                            </td>
                            <td className="px-4 py-2.5">
                              <span className="inline-flex items-center gap-1 text-accent font-semibold">
                                {r.relationshipType}
                                <ArrowRight className="h-3 w-3" />
                              </span>
                            </td>
                            <td className="px-4 py-2.5 text-foreground">{r.targetName}</td>
                            <td className="px-4 py-2.5">
                              <Badge variant={r.isResolved ? "success" : "warning"}>
                                {r.isResolved ? "resolved" : "unresolved"}
                              </Badge>
                            </td>
                            <td className="px-4 py-2.5 text-muted-foreground">{r.lineNumber}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </div>
          ) : (
            /* 7. Errors */
            detail.errors.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5 text-success" />}
                title="Zero parser errors"
                description="Every analyzed source file parsed cleanly without syntax or limit errors."
              />
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider">
                      <tr>
                        <th className="px-4 py-3">File</th>
                        <th className="px-4 py-3">Error Type</th>
                        <th className="px-4 py-3">Location</th>
                        <th className="px-4 py-3">Message</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {detail.errors.map((err, i) => (
                        <tr key={`${err.filePath}-${i}`} className="hover:bg-surface-muted/40">
                          <td className="px-4 py-3 font-mono font-medium text-foreground">
                            {err.filePath}
                          </td>
                          <td className="px-4 py-3">
                            <Badge variant={err.recoverable ? "warning" : "danger"}>
                              {err.errorType}
                            </Badge>
                          </td>
                          <td className="px-4 py-3 font-mono text-muted-foreground whitespace-nowrap">
                            {err.line ? `${err.line}${err.column ? `:${err.column}` : ""}` : "—"}
                          </td>
                          <td className="px-4 py-3 text-muted-foreground max-w-md">
                            {err.message}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )
          )}
        </>
      ) : null}
    </div>
  );
}
