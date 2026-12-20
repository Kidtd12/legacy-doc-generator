"use client";

import { Check, Copy, Download, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useId, useState, useSyncExternalStore } from "react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { sanitizeFilenameSegment, sanitizeSvgForInlineRender } from "@/lib/security/sanitize";
import type { StoredGeneratedDiagram } from "@/types/documentation";

function subscribeTheme(callback: () => void) {
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

export function MermaidDiagramCard({ diagram }: { diagram: StoredGeneratedDiagram }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const isDark = useSyncExternalStore(
    subscribeTheme,
    () => document.documentElement.classList.contains("dark"),
    () => false
  );

  const [svg, setSvg] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function render() {
      try {
        const mermaidMod = await import("mermaid");
        const mermaid = mermaidMod.default;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: "strict",
          theme: isDark ? "dark" : "default",
          fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
        });

        const uniqueId = `ldg_mmd_${diagram.id}_${reactId}_${isDark ? "d" : "l"}`;
        const { svg: renderedSvg } = await mermaid.render(uniqueId, diagram.mermaidCode);
        const safeSvg = sanitizeSvgForInlineRender(renderedSvg);
        if (!cancelled) {
          if (!safeSvg) {
            setSvg(null);
            setRenderError("Rendered diagram output failed safety validation.");
          } else {
            setSvg(safeSvg);
            setRenderError(null);
          }
        }
      } catch (err) {
        if (!cancelled) {
          setSvg(null);
          setRenderError(
            err instanceof Error ? err.message : "Unable to render Mermaid diagram."
          );
        }
      }
    }
    render();
    return () => {
      cancelled = true;
    };
  }, [diagram.id, diagram.mermaidCode, isDark, reactId]);

  async function handleCopy() {
    await navigator.clipboard.writeText(diagram.mermaidCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  function handleDownloadSvg() {
    if (!svg) return;
    const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${sanitizeFilenameSegment(diagram.title, "diagram")}.svg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <CardTitle>{diagram.title}</CardTitle>
            <Badge variant="info">{diagram.diagramType.replaceAll("_", " ")}</Badge>
          </div>
          {diagram.description ? <CardDescription>{diagram.description}</CardDescription> : null}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.15).toFixed(2))))}
            title="Zoom out"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <span className="text-[11px] font-mono text-muted-foreground w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
            title="Zoom in"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleCopy}
            title="Copy Mermaid source"
            className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-background px-2.5 text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-success" /> : <Copy className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{copied ? "Copied" : "Source"}</span>
          </button>
          <button
            type="button"
            disabled={!svg}
            onClick={handleDownloadSvg}
            title="Download SVG"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground disabled:opacity-40 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
        </div>
      </CardHeader>
      <CardContent className="bg-background/50 p-4 sm:p-6">
        {renderError ? (
          <div className="space-y-3">
            <Alert variant="warning" title="Diagram render failed">
              {renderError}
            </Alert>
            <pre className="code-viewer overflow-x-auto rounded-xl border border-border p-4 font-mono text-xs">
              {diagram.mermaidCode}
            </pre>
          </div>
        ) : !svg ? (
          <div className="flex h-40 items-center justify-center text-xs text-muted-foreground">
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent border-t-transparent mr-2" />
            Rendering Mermaid diagram...
          </div>
        ) : (
          <div className="overflow-auto rounded-xl border border-border bg-surface p-4">
            <div
              className="origin-top-left transition-transform [&_svg]:max-w-none"
              style={{ transform: `scale(${zoom})` }}
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
