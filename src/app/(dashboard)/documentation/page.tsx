import type { Metadata } from "next";
import Link from "next/link";
import { Clock, FileText } from "lucide-react";

export const metadata: Metadata = {
  title: "Documentation Coming Soon",
};

export default function DocumentationPlaceholderPage() {
  return (
    <div className="flex min-h-[65vh] items-center justify-center p-4">
      <div className="max-w-md w-full text-center space-y-5 rounded-3xl border border-border bg-surface p-10 shadow-[0_8px_30px_rgba(20,24,48,0.06)] dark:shadow-[0_8px_30px_rgba(0,0,0,0.35)]">
        <div className="relative mx-auto flex h-24 w-24 items-center justify-center">
          <div className="absolute inset-0 rounded-full bg-indigo-500/15 blur-xl" />
          <div className="relative flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#4f46e5] to-[#7c3aed] text-white shadow-[0_12px_28px_rgba(99,102,241,0.35)]">
            <FileText className="h-9 w-9" aria-hidden="true" />
            <span className="absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-surface border-2 border-indigo-500/30 text-accent shadow-sm">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <span className="inline-flex items-center rounded-full bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent">
            Scheduled for Phase 5
          </span>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Documentation Coming Soon
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Automated project overviews, function/class references, and Mermaid diagrams will
            launch right after the Phase 4 AST analyzer is complete.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/dashboard"
            className="btn-gradient inline-flex h-10 items-center justify-center rounded-xl px-5 text-sm font-medium text-white transition-all"
          >
            Go Back to Dashboard
          </Link>
        </div>
      </div>
    </div>
  );
}
