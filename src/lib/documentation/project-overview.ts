import {
  formatDocHeader,
  formatEmptySection,
  formatFactNotice,
} from "@/lib/documentation/templates/sections";
import type {
  DocSectionGenerator,
  DocumentationGenerationInput,
  GeneratedDocDraft,
} from "@/lib/documentation/types";
import {
  buildMarkdownTable,
  formatCodeBlock,
  formatCodeSpan,
} from "@/lib/documentation/utils/markdown";

const ENTRY_POINT_PATTERN =
  /(?:^|\/)(?:index|main|app|server|route|page|layout)\.(?:[cm]?[jt]sx?|py|java|php)$/i;

function buildAsciiDirectoryTree(paths: ReadonlyArray<string>, maxLines = 80): string {
  const sorted = [...paths].sort((a, b) => a.localeCompare(b));
  const shown = sorted.slice(0, maxLines);
  const lines = shown.map((p) => `- ${p}`);
  if (sorted.length > maxLines) {
    lines.push(`- ... and ${sorted.length - maxLines} more file(s)`);
  }
  return lines.join("\n");
}

function detectConfirmedTechnologies(input: DocumentationGenerationInput): string[] {
  const confirmed = new Set<string>();

  if (input.project.techStack) {
    confirmed.add(`${input.project.techStack} (user-provided metadata)`);
  }

  const pkg = input.packageJsonSummary;
  const allPkgs = new Set([...(pkg?.dependencies ?? []), ...(pkg?.devDependencies ?? [])]);

  const knownMarkers: Array<[string, string]> = [
    ["next", "Next.js (confirmed via package.json)"],
    ["react", "React (confirmed via package.json)"],
    ["express", "Express.js (confirmed via package.json)"],
    ["typescript", "TypeScript (confirmed via package.json)"],
    ["tailwindcss", "Tailwind CSS (confirmed via package.json)"],
    ["mysql2", "MySQL via mysql2 (confirmed via package.json)"],
    ["zod", "Zod validation (confirmed via package.json)"],
    ["prisma", "Prisma (confirmed via package.json)"],
    ["axios", "Axios (confirmed via package.json)"],
  ];

  for (const [pkgName, label] of knownMarkers) {
    if (allPkgs.has(pkgName)) confirmed.add(label);
  }

  if (input.analysis.apiEndpoints.some((ep) => ep.framework === "nextjs_app_router")) {
    confirmed.add("Next.js App Router Route Handlers (confirmed via AST)");
  }
  if (input.analysis.apiEndpoints.some((ep) => ep.framework === "express")) {
    confirmed.add("Express-style HTTP routes (confirmed via AST)");
  }

  return Array.from(confirmed);
}

export const projectOverviewGenerator: DocSectionGenerator = {
  id: "projectOverview",
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[] {
    const m = input.analysis.session.metrics;
    const generatedAt = new Date().toISOString();

    const languageCounts = new Map<string, number>();
    for (const file of input.sourceFiles) {
      languageCounts.set(file.language, (languageCounts.get(file.language) ?? 0) + 1);
    }
    const languageRows = Array.from(languageCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([lang, count]) => [lang, String(count)]);

    const technologies = detectConfirmedTechnologies(input);
    const entryPoints = input.sourceFiles
      .filter((f) => ENTRY_POINT_PATTERN.test(f.relativePath))
      .map((f) => f.relativePath);

    const externalDeps = Array.from(
      new Set(
        input.analysis.dependencies
          .filter((d) => d.resolvedType === "external")
          .map((d) => d.sourceSpecifier)
      )
    ).sort();

    const internalModules = Array.from(
      new Set(
        input.analysis.dependencies
          .filter((d) => d.resolvedType === "internal" && d.targetFilePath)
          .map((d) => d.targetFilePath!)
      )
    ).sort();

    const sections: string[] = [
      formatDocHeader({
        title: `${input.project.name} — Project Overview`,
        subtitle: input.project.description ?? "_No project description was provided in project settings._",
        sessionPublicId: input.analysis.session.publicId,
        generatedAt,
      }),
      "",
      "## Summary Metrics",
      buildMarkdownTable(
        ["Metric", "Value"],
        [
          ["Primary Language (declared)", input.project.primaryLanguage],
          ["Project Type (declared)", input.project.projectType],
          ["Version (declared)", input.project.versionLabel ?? "Not specified"],
          ["Total Source Files", String(m.totalFiles)],
          ["Analyzed Files (parsed / partial)", `${m.analyzedFiles + m.partialFiles}`],
          ["Unsupported Files", String(m.unsupportedFiles)],
          ["Failed Files", String(m.failedFiles)],
          ["Functions", String(m.functionsCount)],
          ["Methods & Constructors", String(m.methodsCount)],
          ["Classes", String(m.classesCount)],
          ["Interfaces", String(m.interfacesCount)],
          ["Enums / Type Aliases / Namespaces", `${m.enumsCount} / ${m.typeAliasesCount} / ${m.namespacesCount}`],
          ["API Endpoints Detected", String(m.apiEndpointsCount)],
          ["Dependencies Recorded", String(m.dependenciesCount)],
        ]
      ),
      "",
      "## Detected Languages",
      languageRows.length > 0
        ? buildMarkdownTable(["Language", "Files"], languageRows)
        : formatEmptySection("No uploaded source files found."),
      "",
      "## Confirmed Frameworks & Technologies",
      technologies.length > 0
        ? technologies.map((t) => `- ${t}`).join("\n")
        : formatEmptySection(
            "No frameworks could be confirmed from package.json or AST route patterns."
          ),
      "",
      "## Identified Entry Points",
      entryPoints.length > 0
        ? entryPoints.slice(0, 30).map((ep) => `- ${formatCodeSpan(ep)}`).join("\n")
        : formatEmptySection("No conventional entry-point filenames (index, main, app, server, route, page) were detected."),
      "",
      "## External Dependencies",
      externalDeps.length > 0
        ? externalDeps.slice(0, 50).map((dep) => `- ${formatCodeSpan(dep)}`).join("\n")
        : formatEmptySection(
            "No confirmed external package dependencies (upload package.json to confirm bare npm imports)."
          ),
      "",
      "## Referenced Internal Modules",
      internalModules.length > 0
        ? internalModules.slice(0, 50).map((mod) => `- ${formatCodeSpan(mod)}`).join("\n")
        : formatEmptySection("No resolved internal file-to-file imports were detected."),
      "",
      "## Project Structure",
      input.sourceFiles.length > 0
        ? formatCodeBlock(buildAsciiDirectoryTree(input.sourceFiles.map((f) => f.relativePath)))
        : formatEmptySection("No source files uploaded."),
      "",
      formatFactNotice(
        [
          `${m.analyzedFiles + m.partialFiles} of ${m.totalFiles} source file(s) parsed via Babel AST.`,
          `${externalDeps.length} confirmed external package(s) and ${internalModules.length} resolved internal module(s).`,
        ],
        [
          "Business domain purpose cannot be guaranteed from static syntax alone.",
          "Runtime-injected configuration, dynamic requires, and external environment variables are not executed or inspected.",
        ]
      ),
    ];

    return [
      {
        scopeType: "project_overview",
        sourceFileId: null,
        componentId: null,
        title: "Project Overview",
        slug: "project-overview",
        markdownContent: sections.join("\n"),
        metadata: {
          metrics: m,
          confirmedTechnologies: technologies,
          entryPoints,
        },
      },
    ];
  },
};
