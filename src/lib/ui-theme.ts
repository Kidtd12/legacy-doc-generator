export interface LanguageVisual {
  bannerGradient: string;
  chipBg: string;
  chipText: string;
  iconBg: string;
  iconColor: string;
  badgeText: string;
}

const visuals: Record<string, LanguageVisual> = {
  typescript: {
    bannerGradient: "from-[#4338ca] via-[#6366f1] to-[#818cf8]",
    chipBg: "bg-indigo-500/10 border-indigo-500/20",
    chipText: "text-indigo-600 dark:text-indigo-300",
    iconBg: "bg-indigo-500/15",
    iconColor: "text-indigo-600 dark:text-indigo-300",
    badgeText: "TS",
  },
  javascript: {
    bannerGradient: "from-[#0284c7] via-[#0ea5e9] to-[#38bdf8]",
    chipBg: "bg-sky-500/10 border-sky-500/20",
    chipText: "text-sky-700 dark:text-sky-300",
    iconBg: "bg-sky-500/15",
    iconColor: "text-sky-600 dark:text-sky-300",
    badgeText: "JS",
  },
  python: {
    bannerGradient: "from-[#047857] via-[#0d9488] to-[#10b981]",
    chipBg: "bg-emerald-500/10 border-emerald-500/20",
    chipText: "text-emerald-700 dark:text-emerald-300",
    iconBg: "bg-emerald-500/15",
    iconColor: "text-emerald-600 dark:text-emerald-300",
    badgeText: "PY",
  },
  java: {
    bannerGradient: "from-[#c2410c] via-[#ea580c] to-[#f59e0b]",
    chipBg: "bg-orange-500/10 border-orange-500/20",
    chipText: "text-orange-700 dark:text-orange-300",
    iconBg: "bg-orange-500/15",
    iconColor: "text-orange-600 dark:text-orange-300",
    badgeText: "JV",
  },
  csharp: {
    bannerGradient: "from-[#6d28d9] via-[#7c3aed] to-[#a855f7]",
    chipBg: "bg-violet-500/10 border-violet-500/20",
    chipText: "text-violet-700 dark:text-violet-300",
    iconBg: "bg-violet-500/15",
    iconColor: "text-violet-600 dark:text-violet-300",
    badgeText: "C#",
  },
  php: {
    bannerGradient: "from-[#3730a3] via-[#4f46e5] to-[#6366f1]",
    chipBg: "bg-indigo-500/10 border-indigo-500/20",
    chipText: "text-indigo-700 dark:text-indigo-300",
    iconBg: "bg-indigo-500/15",
    iconColor: "text-indigo-600 dark:text-indigo-300",
    badgeText: "PHP",
  },
  cpp: {
    bannerGradient: "from-[#0f766e] via-[#0891b2] to-[#3b82f6]",
    chipBg: "bg-cyan-500/10 border-cyan-500/20",
    chipText: "text-cyan-700 dark:text-cyan-300",
    iconBg: "bg-cyan-500/15",
    iconColor: "text-cyan-600 dark:text-cyan-300",
    badgeText: "C++",
  },
  c: {
    bannerGradient: "from-[#334155] via-[#475569] to-[#64748b]",
    chipBg: "bg-slate-500/10 border-slate-500/20",
    chipText: "text-slate-700 dark:text-slate-300",
    iconBg: "bg-slate-500/15",
    iconColor: "text-slate-600 dark:text-slate-300",
    badgeText: "C",
  },
  mixed: {
    bannerGradient: "from-[#4f46e5] via-[#7c3aed] to-[#ec4899]",
    chipBg: "bg-fuchsia-500/10 border-fuchsia-500/20",
    chipText: "text-fuchsia-700 dark:text-fuchsia-300",
    iconBg: "bg-fuchsia-500/15",
    iconColor: "text-fuchsia-600 dark:text-fuchsia-300",
    badgeText: "MX",
  },
};

export function getLanguageVisual(language: string): LanguageVisual {
  return visuals[language] ?? visuals.typescript;
}
