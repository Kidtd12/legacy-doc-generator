import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows, withTransaction } from "@/lib/db/pool";
import type { ParseStatus, SourceFileItem, SourceFileWithContent } from "@/types/domain";

interface SourceFileRow extends RowDataPacket {
  id: number;
  project_id: number;
  relative_path: string;
  filename: string;
  extension: string;
  language: string;
  mime_type: string | null;
  size_bytes: number;
  line_count: number;
  sha256_hash: string;
  parse_status: ParseStatus;
  parse_error: string | null;
  created_at: Date;
  updated_at: Date;
}

interface SourceFileContentRow extends SourceFileRow {
  content: string;
}

interface ExistingPathRow extends RowDataPacket {
  id: number;
  relative_path: string;
}

function mapSourceFileRow(row: SourceFileRow): SourceFileItem {
  return {
    id: Number(row.id),
    relativePath: row.relative_path,
    filename: row.filename,
    extension: row.extension,
    language: row.language,
    mimeType: row.mime_type,
    sizeBytes: Number(row.size_bytes),
    lineCount: Number(row.line_count),
    sha256Hash: row.sha256_hash,
    parseStatus: row.parse_status,
    parseError: row.parse_error,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function listSourceFilesForProject(
  projectId: number,
  userId: number,
  search = ""
): Promise<SourceFileItem[]> {
  const hasSearch = search.trim().length > 0;
  const rows = await queryRows<SourceFileRow>(
    `SELECT
       sf.id, sf.project_id, sf.relative_path, sf.filename, sf.extension,
       sf.language, sf.mime_type, sf.size_bytes, sf.line_count,
       sf.sha256_hash, sf.parse_status, sf.parse_error,
       sf.created_at, sf.updated_at
     FROM source_files sf
     INNER JOIN projects p ON p.id = sf.project_id
     WHERE sf.project_id = ? AND p.user_id = ?
       ${hasSearch ? "AND sf.relative_path LIKE ?" : ""}
     ORDER BY sf.relative_path ASC`,
    hasSearch ? [projectId, userId, `%${search.trim()}%`] : [projectId, userId]
  );

  return rows.map(mapSourceFileRow);
}

export async function getSourceFileWithContentForUser(
  projectId: number,
  fileId: number,
  userId: number
): Promise<SourceFileWithContent | null> {
  const rows = await queryRows<SourceFileContentRow>(
    `SELECT
       sf.id, sf.project_id, sf.relative_path, sf.filename, sf.extension,
       sf.language, sf.mime_type, sf.size_bytes, sf.line_count,
       sf.sha256_hash, sf.parse_status, sf.parse_error,
       sf.created_at, sf.updated_at,
       sfc.content
     FROM source_files sf
     INNER JOIN projects p ON p.id = sf.project_id
     INNER JOIN source_file_contents sfc ON sfc.source_file_id = sf.id
     WHERE sf.id = ? AND sf.project_id = ? AND p.user_id = ?
     LIMIT 1`,
    [fileId, projectId, userId]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    ...mapSourceFileRow(row),
    content: row.content,
  };
}

export async function getExistingPathsMap(
  projectId: number
): Promise<Map<string, number>> {
  const rows = await queryRows<ExistingPathRow>(
    `SELECT id, relative_path FROM source_files WHERE project_id = ?`,
    [projectId]
  );
  const map = new Map<string, number>();
  for (const row of rows) {
    map.set(row.relative_path, Number(row.id));
  }
  return map;
}

export interface UpsertSourceFileInput {
  projectId: number;
  relativePath: string;
  filename: string;
  extension: string;
  language: string;
  mimeType: string | null;
  sizeBytes: number;
  lineCount: number;
  sha256Hash: string;
  content: string;
}

export async function insertSourceFileTransactional(
  input: UpsertSourceFileInput
): Promise<number> {
  return withTransaction(async (conn) => {
    const [result] = await conn.execute<ResultSetHeader>(
      `INSERT INTO source_files
         (project_id, relative_path, filename, extension, language, mime_type, size_bytes, line_count, sha256_hash, parse_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
      [
        input.projectId,
        input.relativePath,
        input.filename,
        input.extension,
        input.language,
        input.mimeType,
        input.sizeBytes,
        input.lineCount,
        input.sha256Hash,
      ]
    );
    const fileId = Number(result.insertId);
    await conn.execute(
      `INSERT INTO source_file_contents (source_file_id, content) VALUES (?, ?)`,
      [fileId, input.content]
    );
    return fileId;
  });
}

export async function replaceSourceFileTransactional(
  fileId: number,
  input: UpsertSourceFileInput
): Promise<void> {
  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE source_files
       SET filename = ?, extension = ?, language = ?, mime_type = ?,
           size_bytes = ?, line_count = ?, sha256_hash = ?,
           parse_status = 'pending', parse_error = NULL
       WHERE id = ? AND project_id = ?`,
      [
        input.filename,
        input.extension,
        input.language,
        input.mimeType,
        input.sizeBytes,
        input.lineCount,
        input.sha256Hash,
        fileId,
        input.projectId,
      ]
    );
    await conn.execute(
      `INSERT INTO source_file_contents (source_file_id, content)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE content = VALUES(content)`,
      [fileId, input.content]
    );
  });
}

export async function deleteSourceFileForUser(
  projectId: number,
  fileId: number,
  userId: number
): Promise<SourceFileItem | null> {
  const rows = await queryRows<SourceFileRow>(
    `SELECT
       sf.id, sf.project_id, sf.relative_path, sf.filename, sf.extension,
       sf.language, sf.mime_type, sf.size_bytes, sf.line_count,
       sf.sha256_hash, sf.parse_status, sf.parse_error,
       sf.created_at, sf.updated_at
     FROM source_files sf
     INNER JOIN projects p ON p.id = sf.project_id
     WHERE sf.id = ? AND sf.project_id = ? AND p.user_id = ?
     LIMIT 1`,
    [fileId, projectId, userId]
  );

  if (rows.length === 0) return null;

  await executeSql(
    `DELETE sf FROM source_files sf
     INNER JOIN projects p ON p.id = sf.project_id
     WHERE sf.id = ? AND sf.project_id = ? AND p.user_id = ?`,
    [fileId, projectId, userId]
  );

  return mapSourceFileRow(rows[0]);
}
