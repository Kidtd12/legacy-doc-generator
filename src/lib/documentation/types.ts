import type { AnalysisSessionDetail } from "@/types/analysis";

export type DocScopeType =
  | "project_overview"
  | "architecture"
  | "file"
  | "function"
  | "class"
  | "interface"
  | "api_reference"
  | "dependency_report"
  | "relationships"
  | "structure_summary";

export type DiagramType =
  | "class_diagram"
  | "dependency_graph"
  | "function_relationship"
  | "flowchart"
  | "architecture"
  | "api_relationship";

export type DocGenerationStatus =
  | "pending"
  | "generating"
  | "completed"
  | "partial"
  | "failed";

export interface DocSectionSelection {
  projectOverview: boolean;
  architecture: boolean;
  files: boolean;
  functions: boolean;
  classes: boolean;
  interfaces: boolean;
  apiReference: boolean;
  dependencies: boolean;
  relationships: boolean;
  diagrams: boolean;
}

export const DEFAULT_DOC_SECTIONS: DocSectionSelection = {
  projectOverview: true,
  architecture: true,
  files: true,
  functions: true,
  classes: true,
  interfaces: true,
  apiReference: true,
  dependencies: true,
  relationships: true,
  diagrams: true,
};

export interface DocumentationSourceFileMeta {
  id: number;
  relativePath: string;
  filename: string;
  extension: string;
  language: string;
  sizeBytes: number;
  lineCount: number;
  parseStatus: string;
  parseError: string | null;
  /** Optional raw content used strictly for static AST flowchart extraction (never executed). */
  content?: string;
}

export interface DocumentationGenerationInput {
  project: {
    id: number;
    publicId: string;
    name: string;
    description: string | null;
    primaryLanguage: string;
    projectType: string;
    techStack: string | null;
    versionLabel: string | null;
  };
  analysis: AnalysisSessionDetail;
  sourceFiles: DocumentationSourceFileMeta[];
  /** Optional parsed package.json summary for factual tech/dependency reporting. */
  packageJsonSummary?: {
    name?: string | null;
    version?: string | null;
    dependencies: string[];
    devDependencies: string[];
  } | null;
  sections?: Partial<DocSectionSelection>;
}

export interface GeneratedDocDraft {
  scopeType: DocScopeType;
  sourceFileId: number | null;
  componentId: number | null;
  title: string;
  slug: string;
  markdownContent: string;
  metadata: Record<string, unknown>;
}

export interface GeneratedDiagramDraft {
  diagramType: DiagramType;
  sourceFileId: number | null;
  componentId: number | null;
  title: string;
  mermaidCode: string;
  description: string | null;
}

export interface DocumentationGenerationError {
  section: string;
  message: string;
  recoverable: boolean;
}

export interface DocumentationGenerationResult {
  status: DocGenerationStatus;
  docs: GeneratedDocDraft[];
  diagrams: GeneratedDiagramDraft[];
  errors: DocumentationGenerationError[];
  warnings: string[];
  generatedAt: string;
}

export interface DocSectionGenerator {
  readonly id: keyof DocSectionSelection;
  generate(input: DocumentationGenerationInput): GeneratedDocDraft[];
}

export interface DiagramGenerator {
  readonly id: string;
  readonly diagramType: DiagramType;
  generate(input: DocumentationGenerationInput): GeneratedDiagramDraft[];
}
