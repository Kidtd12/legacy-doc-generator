import type { DocScopeType, DiagramType } from "@/lib/documentation/types";
import type { ExportSectionKey } from "@/types/export";
import type {
  DocumentationRunSummary,
  StoredGeneratedDiagram,
  StoredGeneratedDoc,
} from "@/types/documentation";

export interface ExportProjectMeta {
  publicId: string;
  name: string;
  description: string | null;
  primaryLanguage: string;
  projectType: string;
  techStack: string | null;
  versionLabel: string | null;
}

export interface ExportSourceInput {
  project: ExportProjectMeta;
  run: DocumentationRunSummary;
  docs: StoredGeneratedDoc[];
  diagrams: StoredGeneratedDiagram[];
  selectedSections: ExportSectionKey[];
  includeDiagrams: boolean;
  exportedAtIso: string;
}

export interface ExportFileEntry {
  /** Safe relative POSIX path inside export root folder. */
  path: string;
  content: string | Buffer;
}

export interface GeneratedExportArtifact {
  filename: string;
  mimeType: string;
  buffer: Buffer;
  warnings: string[];
}

export const SCOPE_TO_SECTION: Partial<Record<DocScopeType, ExportSectionKey>> = {
  project_overview: "projectOverview",
  architecture: "architecture",
  structure_summary: "architecture",
  file: "files",
  function: "functions",
  class: "classes",
  interface: "interfaces",
  api_reference: "apiReference",
  dependency_report: "dependencies",
  relationships: "relationships",
};

export const SECTION_ORDER: ExportSectionKey[] = [
  "projectOverview",
  "architecture",
  "files",
  "functions",
  "classes",
  "interfaces",
  "apiReference",
  "dependencies",
  "relationships",
];

export const SECTION_TITLES: Record<ExportSectionKey, string> = {
  projectOverview: "Project Overview",
  architecture: "Architecture",
  files: "File Documentation",
  functions: "Functions & Methods",
  classes: "Classes",
  interfaces: "Interfaces & Types",
  apiReference: "API Reference",
  dependencies: "Dependencies",
  relationships: "Component Relationships",
};

export const DIAGRAM_FILENAMES: Record<DiagramType, string> = {
  class_diagram: "class-diagram.mmd",
  dependency_graph: "dependency-diagram.mmd",
  architecture: "architecture-diagram.mmd",
  function_relationship: "function-relationships.mmd",
  api_relationship: "api-relationships.mmd",
  flowchart: "flowchart.mmd",
};

export function filterDocsBySections(
  docs: StoredGeneratedDoc[],
  selectedSections: ExportSectionKey[]
): StoredGeneratedDoc[] {
  const allowed = new Set<ExportSectionKey>(selectedSections);
  return docs.filter((doc) => {
    const mapped = SCOPE_TO_SECTION[doc.scopeType];
    return mapped ? allowed.has(mapped) : false;
  });
}

export function groupDocsBySection(
  docs: StoredGeneratedDoc[]
): Map<ExportSectionKey, StoredGeneratedDoc[]> {
  const grouped = new Map<ExportSectionKey, StoredGeneratedDoc[]>();
  for (const key of SECTION_ORDER) {
    grouped.set(key, []);
  }
  for (const doc of docs) {
    const key = SCOPE_TO_SECTION[doc.scopeType];
    if (!key) continue;
    const list = grouped.get(key);
    if (list) list.push(doc);
  }
  return grouped;
}
