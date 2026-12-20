export type ExportFormat = "markdown" | "pdf" | "zip";
export type ExportStatus = "pending" | "generating" | "completed" | "failed";

export type ExportSectionKey =
  | "projectOverview"
  | "architecture"
  | "files"
  | "functions"
  | "classes"
  | "interfaces"
  | "apiReference"
  | "dependencies"
  | "relationships";

export const EXPORT_SECTION_OPTIONS: Array<{
  key: ExportSectionKey;
  label: string;
  description: string;
}> = [
  { key: "projectOverview", label: "Project Overview", description: "Summary, metrics, stack & structure" },
  { key: "architecture", label: "Architecture", description: "Module layout & entry points" },
  { key: "files", label: "Files", description: "File-by-file documentation" },
  { key: "functions", label: "Functions & Methods", description: "Signatures, params & return types" },
  { key: "classes", label: "Classes", description: "Properties, constructors & inheritance" },
  { key: "interfaces", label: "Interfaces & Types", description: "Contracts, enums & type aliases" },
  { key: "apiReference", label: "API Reference", description: "Detected HTTP routes & handlers" },
  { key: "dependencies", label: "Dependencies", description: "Internal, external & builtin imports" },
  { key: "relationships", label: "Relationships", description: "Calls, imports & inheritance links" },
];

export const ALL_EXPORT_SECTIONS: ExportSectionKey[] = EXPORT_SECTION_OPTIONS.map((o) => o.key);

export interface DocumentationExportSummary {
  id: number;
  publicId: string;
  projectPublicId: string;
  projectName: string;
  documentationRunPublicId: string;
  exportFormat: ExportFormat;
  selectedSections: ExportSectionKey[];
  includeDiagrams: boolean;
  status: ExportStatus;
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string | null;
  errorMessage: string | null;
  warnings: string[];
  createdAt: string;
  completedAt: string | null;
}

export interface ExportLimits {
  maxArtifactBytes: number;
  maxZipEntries: number;
  maxPdfDocs: number;
  maxDiagramCount: number;
}

export const EXPORT_LIMITS: ExportLimits = {
  maxArtifactBytes: 25 * 1024 * 1024, // 25 MB hard cap per exported file
  maxZipEntries: 2000,
  maxPdfDocs: 500,
  maxDiagramCount: 150,
};
