import crypto from "node:crypto";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows, withTransaction } from "@/lib/db/pool";
import type {
  DocumentationExportSummary,
  ExportFormat,
  ExportSectionKey,
  ExportStatus,
} from "@/types/export";

interface ExportRow extends RowDataPacket {
  id: number;
  public_id: string;
  project_public_id: string;
  project_name: string;
  documentation_run_public_id: string;
  export_format: ExportFormat;
  selected_sections_json: string | ExportSectionKey[] | null;
  include_diagrams: number | boolean;
  status: ExportStatus;
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string | null;
  error_message: string | null;
  warnings_json: string | string[] | null;
  created_at: Date;
  completed_at: Date | null;
}

interface ExportBinaryRow extends RowDataPacket {
  filename: string;
  mime_type: string;
  size_bytes: number;
  sha256_hash: string | null;
  status: ExportStatus;
  content: Buffer | null;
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

function mapExportRow(row: ExportRow): DocumentationExportSummary {
  return {
    id: Number(row.id),
    publicId: row.public_id,
    projectPublicId: row.project_public_id,
    projectName: row.project_name,
    documentationRunPublicId: row.documentation_run_public_id,
    exportFormat: row.export_format,
    selectedSections: parseJson<ExportSectionKey[]>(row.selected_sections_json, []),
    includeDiagrams: Boolean(row.include_diagrams),
    status: row.status,
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    sha256Hash: row.sha256_hash,
    errorMessage: row.error_message,
    warnings: parseJson<string[]>(row.warnings_json, []),
    createdAt: new Date(row.created_at).toISOString(),
    completedAt: row.completed_at ? new Date(row.completed_at).toISOString() : null,
  };
}

export async function createExportRecord(input: {
  projectId: number;
  documentationRunDbId: number;
  documentationRunPublicId: string;
  userId: number;
  exportFormat: ExportFormat;
  selectedSections: ExportSectionKey[];
  includeDiagrams: boolean;
  filename: string;
  mimeType: string;
}): Promise<{ id: number; publicId: string }> {
  const publicId = crypto.randomUUID();
  const result = await executeSql(
    `INSERT INTO documentation_exports
       (public_id, project_id, documentation_run_db_id, documentation_run_public_id,
        user_id, export_format, selected_sections_json, include_diagrams,
        status, filename, mime_type)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'generating', ?, ?)`,
    [
      publicId,
      input.projectId,
      input.documentationRunDbId,
      input.documentationRunPublicId,
      input.userId,
      input.exportFormat,
      JSON.stringify(input.selectedSections),
      input.includeDiagrams ? 1 : 0,
      input.filename.slice(0, 255),
      input.mimeType.slice(0, 128),
    ]
  );
  return { id: Number(result.insertId), publicId };
}

export async function completeExportRecord(input: {
  exportId: number;
  filename: string;
  mimeType: string;
  content: Buffer;
  warnings: string[];
}): Promise<{ sha256Hash: string; sizeBytes: number }> {
  const sha256Hash = crypto.createHash("sha256").update(input.content).digest("hex");
  const sizeBytes = input.content.byteLength;

  await withTransaction(async (conn) => {
    await conn.execute<ResultSetHeader>(
      `INSERT INTO documentation_export_files (export_id, content)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE content = VALUES(content)`,
      [input.exportId, input.content]
    );

    await conn.execute<ResultSetHeader>(
      `UPDATE documentation_exports
       SET status = 'completed',
           filename = ?,
           mime_type = ?,
           size_bytes = ?,
           sha256_hash = ?,
           warnings_json = ?,
           error_message = NULL,
           completed_at = UTC_TIMESTAMP()
       WHERE id = ?`,
      [
        input.filename.slice(0, 255),
        input.mimeType.slice(0, 128),
        sizeBytes,
        sha256Hash,
        input.warnings.length > 0 ? JSON.stringify(input.warnings) : null,
        input.exportId,
      ]
    );
  });

  return { sha256Hash, sizeBytes };
}

export async function failExportRecord(exportId: number, errorMessage: string): Promise<void> {
  await executeSql(
    `UPDATE documentation_exports
     SET status = 'failed',
         error_message = ?,
         completed_at = UTC_TIMESTAMP()
     WHERE id = ?`,
    [errorMessage.slice(0, 1000), exportId]
  );
}

export async function listExportsForProject(
  projectId: number,
  userId: number,
  limit = 50
): Promise<DocumentationExportSummary[]> {
  const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
  const rows = await queryRows<ExportRow>(
    `SELECT
       e.id, e.public_id, p.public_id AS project_public_id, p.name AS project_name,
       e.documentation_run_public_id, e.export_format, e.selected_sections_json,
       e.include_diagrams, e.status, e.filename, e.mime_type, e.size_bytes,
       e.sha256_hash, e.error_message, e.warnings_json, e.created_at, e.completed_at
     FROM documentation_exports e
     INNER JOIN projects p ON p.id = e.project_id
     WHERE e.project_id = ? AND p.user_id = ? AND e.user_id = ?
     ORDER BY e.created_at DESC
     LIMIT ${safeLimit}`,
    [projectId, userId, userId]
  );
  return rows.map(mapExportRow);
}

export async function listExportsForUser(
  userId: number,
  limit = 100
): Promise<DocumentationExportSummary[]> {
  const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
  const rows = await queryRows<ExportRow>(
    `SELECT
       e.id, e.public_id, p.public_id AS project_public_id, p.name AS project_name,
       e.documentation_run_public_id, e.export_format, e.selected_sections_json,
       e.include_diagrams, e.status, e.filename, e.mime_type, e.size_bytes,
       e.sha256_hash, e.error_message, e.warnings_json, e.created_at, e.completed_at
     FROM documentation_exports e
     INNER JOIN projects p ON p.id = e.project_id
     WHERE p.user_id = ? AND e.user_id = ?
     ORDER BY e.created_at DESC
     LIMIT ${safeLimit}`,
    [userId, userId]
  );
  return rows.map(mapExportRow);
}

export async function getExportSummaryForUser(
  projectId: number,
  exportPublicId: string,
  userId: number
): Promise<DocumentationExportSummary | null> {
  const rows = await queryRows<ExportRow>(
    `SELECT
       e.id, e.public_id, p.public_id AS project_public_id, p.name AS project_name,
       e.documentation_run_public_id, e.export_format, e.selected_sections_json,
       e.include_diagrams, e.status, e.filename, e.mime_type, e.size_bytes,
       e.sha256_hash, e.error_message, e.warnings_json, e.created_at, e.completed_at
     FROM documentation_exports e
     INNER JOIN projects p ON p.id = e.project_id
     WHERE e.public_id = ? AND e.project_id = ? AND p.user_id = ? AND e.user_id = ?
     LIMIT 1`,
    [exportPublicId, projectId, userId, userId]
  );
  return rows[0] ? mapExportRow(rows[0]) : null;
}

export async function getExportFileForUser(
  projectId: number,
  exportPublicId: string,
  userId: number
): Promise<{
  filename: string;
  mimeType: string;
  sizeBytes: number;
  sha256Hash: string | null;
  status: ExportStatus;
  content: Buffer | null;
} | null> {
  const rows = await queryRows<ExportBinaryRow>(
    `SELECT
       e.filename, e.mime_type, e.size_bytes, e.sha256_hash, e.status, f.content
     FROM documentation_exports e
     INNER JOIN projects p ON p.id = e.project_id
     LEFT JOIN documentation_export_files f ON f.export_id = e.id
     WHERE e.public_id = ? AND e.project_id = ? AND p.user_id = ? AND e.user_id = ?
     LIMIT 1`,
    [exportPublicId, projectId, userId, userId]
  );
  const row = rows[0];
  if (!row) return null;
  return {
    filename: row.filename,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    sha256Hash: row.sha256_hash,
    status: row.status,
    content: row.content,
  };
}

export async function deleteExportForUser(
  projectId: number,
  exportPublicId: string,
  userId: number
): Promise<boolean> {
  const target = await getExportSummaryForUser(projectId, exportPublicId, userId);
  if (!target) return false;
  const result = await executeSql(
    `DELETE FROM documentation_exports WHERE id = ? AND project_id = ? AND user_id = ?`,
    [target.id, projectId, userId]
  );
  return result.affectedRows > 0;
}
