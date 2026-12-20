import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { queryRows, withTransaction } from "@/lib/db/pool";
import type {
  DiagramType,
  DocGenerationStatus,
  DocScopeType,
  DocSectionSelection,
  DocumentationGenerationError,
  DocumentationGenerationResult,
} from "@/lib/documentation/types";
import type {
  DocumentationRunDetail,
  DocumentationRunSummary,
  StoredGeneratedDiagram,
  StoredGeneratedDoc,
} from "@/types/documentation";

interface DocRunRow extends RowDataPacket {
  id: number;
  public_id: string;
  project_public_id: string;
  project_name: string;
  analysis_session_public_id: string;
  status: DocGenerationStatus;
  selected_sections_json: string | Partial<DocSectionSelection> | null;
  doc_count: number;
  diagram_count: number;
  error_summary: string | null;
  errors_json: string | DocumentationGenerationError[] | null;
  warnings_json: string | string[] | null;
  completed_at: Date | null;
  created_at: Date;
}

interface DocRow extends RowDataPacket {
  id: number;
  generation_run_id: string | null;
  source_file_id: number | null;
  component_id: number | null;
  scope_type: DocScopeType;
  title: string;
  slug: string;
  markdown_content: string;
  status: DocGenerationStatus;
  metadata_json: string | Record<string, unknown> | null;
  created_at: Date;
  updated_at: Date;
}

interface DiagramRow extends RowDataPacket {
  id: number;
  generation_run_id: string | null;
  source_file_id: number | null;
  component_id: number | null;
  diagram_type: DiagramType;
  title: string;
  mermaid_code: string;
  description: string | null;
  status: DocGenerationStatus;
  created_at: Date;
}

function parseJson<T>(raw: string | T | null | undefined, fallback: T): T {
  if (raw === null || raw === undefined) return fallback;
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function mapRunRow(row: DocRunRow): DocumentationRunSummary {
  return {
    id: Number(row.id),
    publicId: row.public_id,
    projectPublicId: row.project_public_id,
    projectName: row.project_name,
    analysisSessionPublicId: row.analysis_session_public_id,
    status: row.status,
    selectedSections: parseJson<Partial<DocSectionSelection>>(row.selected_sections_json, {}),
    docCount: Number(row.doc_count),
    diagramCount: Number(row.diagram_count),
    errorSummary: row.error_summary,
    errors: parseJson<DocumentationGenerationError[]>(row.errors_json, []),
    warnings: parseJson<string[]>(row.warnings_json, []),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export async function persistDocumentationRunTransactional(input: {
  projectId: number;
  analysisSessionId: number;
  triggeredBy: number;
  selectedSections: Partial<DocSectionSelection>;
  result: DocumentationGenerationResult;
}): Promise<string> {
  const runPublicId = crypto.randomUUID();
  const errorSummary =
    input.result.errors.length > 0
      ? `${input.result.errors.length} section error(s) occurred during generation.`
      : null;

  await withTransaction(async (conn) => {
    await conn.execute<ResultSetHeader>(
      `INSERT INTO documentation_runs
         (public_id, project_id, analysis_session_id, triggered_by, status,
          selected_sections_json, doc_count, diagram_count, error_summary,
          errors_json, warnings_json, completed_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())`,
      [
        runPublicId,
        input.projectId,
        input.analysisSessionId,
        input.triggeredBy,
        input.result.status,
        JSON.stringify(input.selectedSections),
        input.result.docs.length,
        input.result.diagrams.length,
        errorSummary,
        input.result.errors.length > 0 ? JSON.stringify(input.result.errors) : null,
        input.result.warnings.length > 0 ? JSON.stringify(input.result.warnings) : null,
      ]
    );

    for (const doc of input.result.docs) {
      await conn.execute(
        `INSERT INTO generated_docs
           (project_id, analysis_session_id, generation_run_id, source_file_id,
            component_id, scope_type, title, slug, markdown_content, status, metadata_json)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.projectId,
          input.analysisSessionId,
          runPublicId,
          doc.sourceFileId,
          doc.componentId,
          doc.scopeType,
          doc.title.slice(0, 255),
          doc.slug.slice(0, 255),
          doc.markdownContent,
          input.result.status === "failed" ? "failed" : "completed",
          JSON.stringify(doc.metadata ?? {}),
        ]
      );
    }

    for (const diag of input.result.diagrams) {
      await conn.execute(
        `INSERT INTO generated_diagrams
           (project_id, analysis_session_id, generation_run_id, source_file_id,
            component_id, diagram_type, title, mermaid_code, description, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          input.projectId,
          input.analysisSessionId,
          runPublicId,
          diag.sourceFileId,
          diag.componentId,
          diag.diagramType,
          diag.title.slice(0, 255),
          diag.mermaidCode,
          diag.description,
          input.result.status === "failed" ? "failed" : "completed",
        ]
      );
    }

    if (input.result.status === "completed" || input.result.status === "partial") {
      await conn.execute(
        `UPDATE projects SET status = 'documented', updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
        [input.projectId]
      );
    }
  });

  return runPublicId;
}

export async function listDocRunsForProject(
  projectId: number,
  userId: number
): Promise<DocumentationRunSummary[]> {
  const rows = await queryRows<DocRunRow>(
    `SELECT
       dr.id, dr.public_id, p.public_id AS project_public_id, p.name AS project_name,
       a.public_id AS analysis_session_public_id, dr.status, dr.selected_sections_json,
       dr.doc_count, dr.diagram_count, dr.error_summary, dr.errors_json,
       dr.warnings_json, dr.completed_at, dr.created_at
     FROM documentation_runs dr
     INNER JOIN projects p ON p.id = dr.project_id
     INNER JOIN analysis_sessions a ON a.id = dr.analysis_session_id
     WHERE dr.project_id = ? AND p.user_id = ?
     ORDER BY dr.created_at DESC
     LIMIT 30`,
    [projectId, userId]
  );
  return rows.map(mapRunRow);
}

export async function listDocRunsForUser(
  userId: number,
  limit = 50
): Promise<DocumentationRunSummary[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const rows = await queryRows<DocRunRow>(
    `SELECT
       dr.id, dr.public_id, p.public_id AS project_public_id, p.name AS project_name,
       a.public_id AS analysis_session_public_id, dr.status, dr.selected_sections_json,
       dr.doc_count, dr.diagram_count, dr.error_summary, dr.errors_json,
       dr.warnings_json, dr.completed_at, dr.created_at
     FROM documentation_runs dr
     INNER JOIN projects p ON p.id = dr.project_id
     INNER JOIN analysis_sessions a ON a.id = dr.analysis_session_id
     WHERE p.user_id = ?
     ORDER BY dr.created_at DESC
     LIMIT ${safeLimit}`,
    [userId]
  );
  return rows.map(mapRunRow);
}

export async function getDocRunDetailForUser(
  projectId: number,
  runPublicId: string,
  userId: number
): Promise<DocumentationRunDetail | null> {
  const runRows = await queryRows<DocRunRow>(
    `SELECT
       dr.id, dr.public_id, p.public_id AS project_public_id, p.name AS project_name,
       a.public_id AS analysis_session_public_id, dr.status, dr.selected_sections_json,
       dr.doc_count, dr.diagram_count, dr.error_summary, dr.errors_json,
       dr.warnings_json, dr.completed_at, dr.created_at
     FROM documentation_runs dr
     INNER JOIN projects p ON p.id = dr.project_id
     INNER JOIN analysis_sessions a ON a.id = dr.analysis_session_id
     WHERE dr.public_id = ? AND dr.project_id = ? AND p.user_id = ?
     LIMIT 1`,
    [runPublicId, projectId, userId]
  );

  if (runRows.length === 0) return null;

  const [docRows, diagRows] = await Promise.all([
    queryRows<DocRow>(
      `SELECT
         id, generation_run_id, source_file_id, component_id, scope_type,
         title, slug, markdown_content, status, metadata_json, created_at, updated_at
       FROM generated_docs
       WHERE generation_run_id = ? AND project_id = ?
       ORDER BY id ASC`,
      [runPublicId, projectId]
    ),
    queryRows<DiagramRow>(
      `SELECT
         id, generation_run_id, source_file_id, component_id, diagram_type,
         title, mermaid_code, description, status, created_at
       FROM generated_diagrams
       WHERE generation_run_id = ? AND project_id = ?
       ORDER BY id ASC`,
      [runPublicId, projectId]
    ),
  ]);

  const docs: StoredGeneratedDoc[] = docRows.map((d) => ({
    id: Number(d.id),
    generationRunId: d.generation_run_id ?? runPublicId,
    sourceFileId: d.source_file_id ? Number(d.source_file_id) : null,
    componentId: d.component_id ? Number(d.component_id) : null,
    scopeType: d.scope_type,
    title: d.title,
    slug: d.slug,
    markdownContent: d.markdown_content,
    status: d.status,
    metadata: parseJson<Record<string, unknown>>(d.metadata_json, {}),
    createdAt: new Date(d.created_at).toISOString(),
    updatedAt: new Date(d.updated_at).toISOString(),
  }));

  const diagrams: StoredGeneratedDiagram[] = diagRows.map((g) => ({
    id: Number(g.id),
    generationRunId: g.generation_run_id ?? runPublicId,
    sourceFileId: g.source_file_id ? Number(g.source_file_id) : null,
    componentId: g.component_id ? Number(g.component_id) : null,
    diagramType: g.diagram_type,
    title: g.title,
    mermaidCode: g.mermaid_code,
    description: g.description,
    status: g.status,
    createdAt: new Date(g.created_at).toISOString(),
  }));

  return {
    run: mapRunRow(runRows[0]),
    docs,
    diagrams,
  };
}
