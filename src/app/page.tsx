import Link from "next/link";
import Link from "next/link";
import {
  ArrowRight,
  Braces,
  Code2,
  Database,
  Download,
  FileCode2,
  GitBranch,
  Lock,
  Network,
  ShieldCheck,
  Terminal,
  Workflow,
} from "lucide-react";
import { BrandLogo } from "@/components/layout/brand-logo";
import { Badge } from "@/components/ui/badge";
import { getCurrentUser } from "@/lib/auth/dal";

const capabilities = [
  {
    icon: Braces,
    title: "AST-Based Static Analysis",
    description:
      "Parses JavaScript and TypeScript into Abstract Syntax Trees to extract classes, methods, functions, parameters, return types, and JSDoc comments without executing code.",
  },
  {
    icon: Network,
    title: "Dependency & Route Discovery",
    description:
      "Maps internal relative imports, external packages, class inheritance chains, and statically identifiable API endpoints across Next.js App Router and Express handlers.",
  },
  {
    icon: Workflow,
    title: "Mermaid.js Diagrams",
    description:
      "Automatically builds class diagrams, module dependency graphs, function control-flow charts, and API relationship diagrams with strict SVG sanitization.",
  },
  {
    icon: FileCode2,
    title: "Structured Documentation Viewer",
    description:
      "Organizes generated docs by project overview, file, class, function, API reference, and dependency report with searchable, filterable navigation.",
  },
  {
    icon: Download,
    title: "Markdown & PDF Export",
    description:
      "Download complete technical documentation bundles as portable Markdown files or formatted PDF reports ready for onboarding and academic reviews.",
  },
  {
    icon: ShieldCheck,
    title: "Secure & Non-Executing",
    description:
      "Uploaded legacy files are validated, isolated from public assets, never executed, and scoped strictly per authenticated developer account in MySQL.",
  },
];

const pipelineSteps = [
  {
    step: "01",
    label: "Upload",
    detail: "Validated JS/TS source files stored privately in MySQL.",
  },
  {
    step: "02",
    label: "Parse AST",
    detail: "Babel AST traversal extracts symbols, imports, routes & CFG.",
  },
  {
    step: "03",
    label: "Synthesize",
    detail: "Deterministic summaries, docs & sanitized Mermaid diagrams.",
  },
  {
    step: "04",
    label: "Explore & Export",
    detail: "Searchable viewer plus Markdown & PDF downloads.",
  },
];

export default async function LandingPage() {
  const user = await getCurrentUser();

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-surface/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo href="/" />
          <nav className="flex items-center gap-3">
            {user ? (
              <Link
                href="/dashboard"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover transition-colors"
              >
                <span>Open Dashboard</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-lg px-3.5 text-sm font-medium text-muted-foreground hover:text-foreground hover:bg-surface-muted transition-colors"
                >
                  Sign in
                </Link>
                <Link
                  href="/register"
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-4 text-sm font-medium text-accent-foreground hover:bg-accent-hover transition-colors shadow-sm"
                >
                  <span>Get started</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </>
            )}
          </nav>
        </div>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border blueprint-grid">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
          <div className="grid gap-12 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-7 space-y-6">
              <Badge variant="info" className="font-mono">
                <Terminal className="h-3 w-3" aria-hidden="true" />
                AST Static Analysis • JS / TS • MySQL
              </Badge>
              <h1 className="text-4xl sm:text-5xl font-bold tracking-tight leading-[1.1] text-foreground">
                Turn undocumented legacy code into{" "}
                <span className="text-accent">structured technical docs</span>.
              </h1>
              <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-muted-foreground">
                LegacyDoc parses uploaded JavaScript and TypeScript source files with an
                Abstract Syntax Tree analyzer to uncover classes, functions, API endpoints,
                dependencies, and Mermaid diagrams—without ever executing untrusted code.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={user ? "/dashboard" : "/register"}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-accent px-5 text-sm font-medium text-accent-foreground hover:bg-accent-hover transition-colors shadow-sm"
                >
                  <span>{user ? "Go to Workspace" : "Create Free Account"}</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <a
                  href="#architecture"
                  className="inline-flex h-11 items-center gap-2 rounded-lg border border-border-strong bg-surface px-5 text-sm font-medium text-foreground hover:bg-surface-muted transition-colors"
                >
                  <span>View Pipeline</span>
                </a>
              </div>
              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-muted-foreground font-mono">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="h-3.5 w-3.5 text-success" aria-hidden="true" />
                  Zero Code Execution
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                  Normalized MySQL (mysql2)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <GitBranch className="h-3.5 w-3.5 text-warning" aria-hidden="true" />
                  Mermaid Diagrams
                </span>
              </div>
            </div>

            {/* Code-to-Doc visual panel */}
            <div className="lg:col-span-5">
              <div className="rounded-xl border border-border-strong bg-surface shadow-lg overflow-hidden">
                <div className="flex items-center justify-between border-b border-border bg-surface-muted px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    legacy-billing/invoiceService.ts
                  </span>
                </div>
                <div className="p-4 font-mono text-xs leading-6 bg-slate-950 text-slate-200 overflow-x-auto">
                  <div>
                    <span className="text-sky-400">export class</span>{" "}
                    <span className="text-emerald-300">InvoiceService</span>{" "}
                    <span className="text-sky-400">extends</span>{" "}
                    <span className="text-amber-300">BaseService</span> {"{"}
                  </div>
                  <div className="pl-4">
                    <span className="text-sky-400">async</span>{" "}
                    <span className="text-violet-300">calculateTotal</span>(
                    <span className="text-slate-300">items: LineItem[]</span>):{" "}
                    <span className="text-amber-300">Promise&lt;number&gt;</span> {"{"}
                  </div>
                  <div className="pl-8 text-slate-500">
                    {"// Undocumented legacy calculation"}
                  </div>
                  <div className="pl-4">{"}"}</div>
                  <div>{"}"}</div>
                </div>
                <div className="border-t border-border bg-surface p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-foreground">
                      <Code2 className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                      Extracted AST Output
                    </span>
                    <Badge variant="success">Parsed</Badge>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                    <div className="rounded-md border border-border bg-surface-muted px-2.5 py-1.5">
                      <span className="text-muted-foreground block text-[10px]">CLASS</span>
                      <span className="text-foreground font-medium">InvoiceService</span>
                    </div>
                    <div className="rounded-md border border-border bg-surface-muted px-2.5 py-1.5">
                      <span className="text-muted-foreground block text-[10px]">EXTENDS</span>
                      <span className="text-foreground font-medium">BaseService</span>
                    </div>
                    <div className="rounded-md border border-border bg-surface-muted px-2.5 py-1.5 col-span-2">
                      <span className="text-muted-foreground block text-[10px]">METHOD</span>
                      <span className="text-foreground font-medium">
                        async calculateTotal(items: LineItem[]) → Promise&lt;number&gt;
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Pipeline */}
      <section id="architecture" className="border-b border-border bg-surface py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl font-bold tracking-tight">Analysis Pipeline</h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Every uploaded file moves through a deterministic, non-executing pipeline backed
              by normalized relational storage in MySQL.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {pipelineSteps.map((item) => (
              <div
                key={item.step}
                className="rounded-xl border border-border bg-background p-5 space-y-2"
              >
                <span className="font-mono text-xs font-semibold text-accent">
                  STEP {item.step}
                </span>
                <h3 className="text-base font-semibold text-foreground">{item.label}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{item.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <h2 className="text-2xl font-bold tracking-tight">
              Built for Real Software Engineering Workflows
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">
              Modular architecture designed to support JavaScript and TypeScript first, with
              extensible analyzer adapters for additional languages.
            </p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {capabilities.map((cap) => {
              const Icon = cap.icon;
              return (
                <div
                  key={cap.title}
                  className="rounded-xl border border-border bg-surface p-6 space-y-3 hover:border-border-strong transition-colors"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-foreground">{cap.title}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    {cap.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-border bg-surface py-8">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-4 px-4 sm:px-6 lg:px-8 text-xs text-muted-foreground">
          <p className="font-medium text-foreground">
            LegacyDoc — Automated Legacy Code Documentation Generator
          </p>
          <p className="font-mono">Next.js App Router • TypeScript • MySQL (mysql2)</p>
        </div>
      </footer>
    </div>
  );
}
