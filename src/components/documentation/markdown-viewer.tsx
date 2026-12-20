"use client";

import { common, createLowlight } from "lowlight";
import type { ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { slugify } from "@/lib/documentation/utils/markdown";

const lowlight = createLowlight(common);

interface HastNode {
  type: string;
  value?: string;
  tagName?: string;
  properties?: { className?: string[] };
  children?: HastNode[];
}

function renderHast(nodes: HastNode[], prefix: string): ReactNode[] {
  return nodes.map((node, idx) => {
    const key = `${prefix}-${idx}`;
    if (node.type === "text") return node.value ?? "";
    if (node.type === "element" && node.tagName) {
      return (
        <span key={key} className={node.properties?.className?.join(" ")}>
          {node.children ? renderHast(node.children, key) : null}
        </span>
      );
    }
    return null;
  });
}

function flattenText(children: ReactNode): string {
  if (typeof children === "string") return children;
  if (typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(flattenText).join("");
  return "";
}

/**
 * Renders generated Markdown safely using react-markdown + remark-gfm.
 * Raw HTML is NOT parsed/executed (zero dangerouslySetInnerHTML).
 * Fenced code blocks are highlighted safely via lowlight HAST -> React elements.
 */
export function MarkdownViewer({ content }: { content: string }) {
  return (
    <div className="space-y-4 text-sm leading-7 text-foreground">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          h1: ({ children }) => (
            <h1 className="text-2xl font-bold tracking-tight text-foreground pb-2 border-b border-border">
              {children}
            </h1>
          ),
          h2: ({ children }) => {
            const id = slugify(flattenText(children), 80);
            return (
              <h2
                id={id}
                className="text-lg font-bold tracking-tight text-foreground pt-4 pb-1 border-b border-border/70 scroll-mt-20"
              >
                {children}
              </h2>
            );
          },
          h3: ({ children }) => {
            const id = slugify(flattenText(children), 80);
            return (
              <h3
                id={id}
                className="text-sm font-bold text-foreground pt-2 scroll-mt-20"
              >
                {children}
              </h3>
            );
          },
          p: ({ children }) => (
            <p className="text-sm leading-7 text-foreground/90">{children}</p>
          ),
          ul: ({ children }) => (
            <ul className="list-disc pl-5 space-y-1 text-sm text-foreground/90">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 space-y-1 text-sm text-foreground/90">{children}</ol>
          ),
          blockquote: ({ children }) => (
            <blockquote className="rounded-xl border border-accent/25 bg-accent-soft/60 px-4 py-3 text-xs leading-relaxed text-foreground/90">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="overflow-x-auto rounded-xl border border-border bg-surface my-2">
              <table className="w-full text-xs text-left border-collapse">{children}</table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-surface-muted border-b border-border text-muted-foreground uppercase tracking-wider text-[11px]">
              {children}
            </thead>
          ),
          th: ({ children }) => <th className="px-3.5 py-2.5 font-semibold">{children}</th>,
          td: ({ children }) => (
            <td className="px-3.5 py-2 border-t border-border/70 align-top">{children}</td>
          ),
          code: ({ className, children }) => {
            const match = /language-([a-zA-Z0-9_-]+)/.exec(className ?? "");
            const text = String(children).replace(/\n$/, "");
            const isBlock = Boolean(match) || text.includes("\n");

            if (!isBlock) {
              return (
                <code className="rounded bg-surface-muted border border-border px-1.5 py-0.5 font-mono text-[12px] text-accent">
                  {children}
                </code>
              );
            }

            let highlighted: ReactNode = text;
            const lang = match?.[1];
            if (lang && text.length < 100_000) {
              try {
                const tree = lowlight.highlight(lang, text) as unknown as {
                  children: HastNode[];
                };
                highlighted = renderHast(tree.children, `md-${lang}`);
              } catch {
                highlighted = text;
              }
            }

            return (
              <pre className="code-viewer overflow-x-auto rounded-xl border border-border p-4 font-mono text-[12px] leading-relaxed my-2">
                <code>{highlighted}</code>
              </pre>
            );
          },
          a: ({ href, children }) => {
            const safeHref =
              href && (href.startsWith("https://") || href.startsWith("http://") || href.startsWith("#"))
                ? href
                : "#";
            return (
              <a
                href={safeHref}
                rel={safeHref.startsWith("http") ? "noopener noreferrer" : undefined}
                target={safeHref.startsWith("http") ? "_blank" : undefined}
                className="text-accent hover:underline"
              >
                {children}
              </a>
            );
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
