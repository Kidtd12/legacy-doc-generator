import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows, type SqlParam } from "@/lib/db/pool";
import type {
  CreateProjectInput,
  ListProjectsQuery,
  UpdateProjectInput,
} from "@/lib/validation/projects";
import type { ProjectListResult, ProjectStatus, ProjectSummary } from "@/types/domain";

interface ProjectRow extends RowDataPacket {
  id: number;
  public_id: string;
  user_id: number;
  name: string;
  description: string | null;
  primary_language: string;
  project_type: string;
  tech_stack: string | null;
  version_label: string | null;
  status: ProjectStatus;
  last_analyzed_at: Date | null;
  created_at: Date;
  updated_at: Date;
  file_count: number | string;
  total_size_bytes: number | string | null;
}

interface CountRow extends RowDataPacket {
  total: number | string;
}

function mapProjectRow(row: ProjectRow): ProjectSummary {
  return {
    id: Number(row.id),
    publicId: row.public_id,
    name: row.name,
    description: row.description,
    primaryLanguage: row.primary_language,
    projectType: row.project_type,
    techStack: row.tech_stack,
    versionLabel: row.version_label,
    status: row.status,
    fileCount: Number(row.file_count ?? 0),
    totalSizeBytes: Number(row.total_size_bytes ?? 0),
    lastAnalyzedAt: row.last_analyzed_at
      ? new Date(row.last_analyzed_at).toISOString()
      : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

const SORT_SQL_MAP: Record<ListProjectsQuery["sort"], string> = {
  updated_desc: "p.updated_at DESC",
  updated_asc: "p.updated_at ASC",
  created_desc: "p.created_at DESC",
  name_asc: "p.name ASC",
  name_desc: "p.name DESC",
  files_desc: "file_count DESC, p.updated_at DESC",
};

export async function listProjectsForUser(
  userId: number,
  query: ListProjectsQuery
): Promise<ProjectListResult> {
  const conditions: string[] = ["p.user_id = ?"];
  const params: SqlParam[] = [userId];

  if (query.q) {
    const like = `%${query.q}%`;
    conditions.push("(p.name LIKE ? OR COALESCE(p.description, '') LIKE ? OR COALESCE(p.tech_stack, '') LIKE ?)");
    params.push(like, like, like);
  }

  if (query.language) {
    conditions.push("p.primary_language = ?");
    params.push(query.language);
  }

  if (query.status) {
    conditions.push("p.status = ?");
    params.push(query.status);
  }

  if (query.projectType) {
    conditions.push("p.project_type = ?");
    params.push(query.projectType);
  }

  const whereClause = conditions.join(" AND ");
  const orderBy = SORT_SQL_MAP[query.sort] ?? "p.updated_at DESC";
  const pageSize = Math.max(1, Math.min(50, Math.floor(query.pageSize)));
  const page = Math.max(1, Math.floor(query.page));
  const offset = (page - 1) * pageSize;

  const [countRows, rows] = await Promise.all([
    queryRows<CountRow>(
      `SELECT COUNT(*) AS total FROM projects p WHERE ${whereClause}`,
      params
    ),
    queryRows<ProjectRow>(
      `SELECT
         p.id, p.public_id, p.user_id, p.name, p.description,
         p.primary_language, p.project_type, p.tech_stack, p.version_label,
         p.status, p.last_analyzed_at, p.created_at, p.updated_at,
         COUNT(sf.id) AS file_count,
         COALESCE(SUM(sf.size_bytes), 0) AS total_size_bytes
       FROM projects p
       LEFT JOIN source_files sf ON sf.project_id = p.id
       WHERE ${whereClause}
       GROUP BY p.id
       ORDER BY ${orderBy}
       LIMIT ${pageSize} OFFSET ${offset}`,
      params
    ),
  ]);

  const total = Number(countRows[0]?.total ?? 0);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return {
    items: rows.map(mapProjectRow),
    total,
    page,
    pageSize,
    totalPages,
  };
}

export async function listRecentProjectsForUser(
  userId: number,
  limit = 5
): Promise<ProjectSummary[]> {
  const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const rows = await queryRows<ProjectRow>(
    `SELECT
       p.id, p.public_id, p.user_id, p.name, p.description,
       p.primary_language, p.project_type, p.tech_stack, p.version_label,
       p.status, p.last_analyzed_at, p.created_at, p.updated_at,
       COUNT(sf.id) AS file_count,
       COALESCE(SUM(sf.size_bytes), 0) AS total_size_bytes
     FROM projects p
     LEFT JOIN source_files sf ON sf.project_id = p.id
     WHERE p.user_id = ?
     GROUP BY p.id
     ORDER BY p.updated_at DESC
     LIMIT ${safeLimit}`,
    [userId]
  );

  return rows.map(mapProjectRow);
}

export async function findProjectByPublicIdForUser(
  publicId: string,
  userId: number
): Promise<ProjectSummary | null> {
  const rows = await queryRows<ProjectRow>(
    `SELECT
       p.id, p.public_id, p.user_id, p.name, p.description,
       p.primary_language, p.project_type, p.tech_stack, p.version_label,
       p.status, p.last_analyzed_at, p.created_at, p.updated_at,
       COUNT(sf.id) AS file_count,
       COALESCE(SUM(sf.size_bytes), 0) AS total_size_bytes
     FROM projects p
     LEFT JOIN source_files sf ON sf.project_id = p.id
     WHERE p.public_id = ? AND p.user_id = ?
     GROUP BY p.id
     LIMIT 1`,
    [publicId, userId]
  );

  return rows.length > 0 ? mapProjectRow(rows[0]) : null;
}

export async function createProject(
  userId: number,
  input: CreateProjectInput
): Promise<ProjectSummary> {
  const publicId = crypto.randomUUID();
  await executeSql(
    `INSERT INTO projects
       (public_id, user_id, name, description, primary_language, project_type, tech_stack, version_label, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'empty')`,
    [
      publicId,
      userId,
      input.name,
      input.description ?? null,
      input.primaryLanguage,
      input.projectType,
      input.techStack ?? null,
      input.versionLabel ?? null,
    ]
  );

  const created = await findProjectByPublicIdForUser(publicId, userId);
  if (!created) {
    throw new Error("Failed to load newly created project.");
  }
  return created;
}

export async function updateProjectForUser(
  publicId: string,
  userId: number,
  input: UpdateProjectInput
): Promise<ProjectSummary | null> {
  const sets: string[] = [];
  const params: SqlParam[] = [];

  if (input.name !== undefined) {
    sets.push("name = ?");
    params.push(input.name);
  }
  if (input.description !== undefined) {
    sets.push("description = ?");
    params.push(input.description);
  }
  if (input.primaryLanguage !== undefined) {
    sets.push("primary_language = ?");
    params.push(input.primaryLanguage);
  }
  if (input.projectType !== undefined) {
    sets.push("project_type = ?");
    params.push(input.projectType);
  }
  if (input.techStack !== undefined) {
    sets.push("tech_stack = ?");
    params.push(input.techStack);
  }
  if (input.versionLabel !== undefined) {
    sets.push("version_label = ?");
    params.push(input.versionLabel);
  }

  if (sets.length === 0) {
    return findProjectByPublicIdForUser(publicId, userId);
  }

  params.push(publicId, userId);
  const result = await executeSql(
    `UPDATE projects SET ${sets.join(", ")} WHERE public_id = ? AND user_id = ?`,
    params
  );

  if (result.affectedRows === 0) return null;
  return findProjectByPublicIdForUser(publicId, userId);
}

export async function deleteProjectForUser(
  publicId: string,
  userId: number
): Promise<boolean> {
  const existing = await findProjectByPublicIdForUser(publicId, userId);
  if (!existing) return false;

  const result = await executeSql(
    `DELETE FROM projects WHERE id = ? AND user_id = ?`,
    [existing.id, userId]
  );
  return result.affectedRows > 0;
}

export async function syncProjectUploadStatus(projectId: number): Promise<void> {
  const rows = await queryRows<CountRow>(
    `SELECT COUNT(*) AS total FROM source_files WHERE project_id = ?`,
    [projectId]
  );
  const count = Number(rows[0]?.total ?? 0);
  const nextStatus: ProjectStatus = count > 0 ? "uploaded" : "empty";
  await executeSql(
    `UPDATE projects
     SET status = CASE
       WHEN status IN ('empty', 'uploaded') THEN ?
       ELSE status
     END,
     updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [nextStatus, projectId]
  );
}
