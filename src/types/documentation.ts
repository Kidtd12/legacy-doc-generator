import type {
  DiagramType,
  DocGenerationStatus,
  DocScopeType,
  DocSectionSelection,
  DocumentationGenerationError,
} from "@/lib/documentation/types";

export interface DocumentationRunSummary {
  id: number;
  publicId: string;
  projectPublicId: string;
  projectName: string;
  analysisSessionPublicId: string;
  status: DocGenerationStatus;
  selectedSections: Partial<DocSectionSelection>;
  docCount: number;
  diagramCount: number;
  errorSummary: string | null;
  errors: DocumentationGenerationError[];
  warnings: string[];
  completedAt: string | null;
  createdAt: string;
}

export interface StoredGeneratedDoc {
  id: number;
  generationRunId: string;
  sourceFileId: number | null;
  componentId: number | null;
  scopeType: DocScopeType;
  title: string;
  slug: string;
  markdownContent: string;
  status: DocGenerationStatus;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface StoredGeneratedDiagram {
  id: number;
  generationRunId: string;
  sourceFileId: number | null;
  componentId: number | null;
  diagramType: DiagramType;
  title: string;
  mermaidCode: string;
  description: string | null;
  status: DocGenerationStatus;
  createdAt: string;
}

export interface DocumentationRunDetail {
  run: DocumentationRunSummary;
  docs: StoredGeneratedDoc[];
  diagrams: StoredGeneratedDiagram[];
}
