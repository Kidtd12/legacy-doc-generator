import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

type AlertVariant = "info" | "success" | "warning" | "danger";

const styles: Record<AlertVariant, { wrap: string; icon: typeof Info }> = {
  info: {
    wrap: "border-accent/25 bg-accent-soft text-foreground",
    icon: Info,
  },
  success: {
    wrap: "border-emerald-500/30 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200",
    icon: CheckCircle2,
  },
  warning: {
    wrap: "border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200",
    icon: TriangleAlert,
  },
  danger: {
    wrap: "border-rose-500/30 bg-rose-500/10 text-rose-900 dark:text-rose-200",
    icon: AlertCircle,
  },
};

export function Alert({
  variant = "info",
  title,
  children,
  className,
}: {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  className?: string;
}) {
  const { wrap, icon: Icon } = styles[variant];
  return (
    <div
      role={variant === "danger" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-lg border px-4 py-3 text-sm", wrap, className)}
    >
      <Icon className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-0.5">
        {title ? <p className="font-semibold">{title}</p> : null}
        <div className="text-current/90">{children}</div>
      </div>
    </div>
  );
}
