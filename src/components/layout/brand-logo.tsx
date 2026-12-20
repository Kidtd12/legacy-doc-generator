import Link from "next/link";
import { Code2 } from "lucide-react";
import { cn } from "@/lib/utils";

export function BrandLogo({
  href = "/",
  inverted = false,
}: {
  href?: string;
  inverted?: boolean;
}) {
  return (
    <Link href={href} className="inline-flex items-center gap-2.5 group">
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#6366f1] to-[#8b5cf6] text-white shadow-[0_4px_14px_rgba(99,102,241,0.4)] transition-transform group-hover:scale-105">
        <Code2 className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="flex flex-col leading-tight">
        <span
          className={cn(
            "text-sm font-bold tracking-tight",
            inverted ? "text-white" : "text-foreground"
          )}
        >
          LegacyDoc
        </span>
        <span
          className={cn(
            "text-[10px] tracking-wide",
            inverted ? "text-[#98a0c2]" : "text-muted-foreground"
          )}
        >
          Code Documentation
        </span>
      </span>
    </Link>
  );
}
