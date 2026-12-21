import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { queryRows, withTransaction, type SqlParam } from "@/lib/db/pool";
import { AppError } from "@/lib/errors";
import type {
  AdminActivityItem,
  AdminAuditLogItem,
  AdminDashboardStats,
  AdminMonitoringOverview,
  AdminProjectDetail,
  AdminProjectItem,
  AdminUserDetail,
  AdminUserItem,
  PaginatedResult,
} from "@/types/admin";
import type { ProjectStatus, UserRole } from "@/types/domain";

interface CountRow extends RowDataPacket {
  cnt: number;
}

interface StatsRow extends RowDataPacket {
  total_users: number;
  total_admins: number;
  active_users: number;
  inactive_users: number;
  total_projects: number;
  total_source_files: number;
  total_code_bytes: number;
  total_analyses: number;
  completed_analyses: number;
  failed_analyses: number;
  total_docs: number;
  total_diagrams: number;
  total_exports: number;
}

interface AdminUserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: number | boolean;
  last_login_at: Date | null;
  project_count: number;
  file_count: number;
  analysis_count: number;
  created_at: Date;
  updated_at: Date;
}

interface AdminProjectRow extends RowDataPacket {
  id: number;
  public_id: string;
  name: string;
  description: string | null;
  primary_language: string;
  project_type: string;
  tech_stack: string | null;
  version_label: string | null;
  status: ProjectStatus;
  owner_id: number;
  owner_name: string;
  owner_email: string;
  file_count: number;
  total_size_bytes: number;
  analysis_count: number;
  doc_run_count: number;
  export_count: number;
  last_analyzed_at: Date | null;
  latest_analysis_status: string | null;
  created_at: Date;
  updated_at: Date;
}

interface AuditLogRow extends RowDataPacket {
  id: number;
  admin_user_id: number | null;
  admin_email: string;
  action: string;
  target_type: string;
  target_id: string | null;
  target_label: string | null;
  metadata_json: string | Record<string, unknown> | null;
  ip_address: string | null;
  created_at: Date;
}

interface ActivityRow extends RowDataPacket {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  action: string;
  description: string;
  project_name: string | null;
  created_at: Date;
}

function parseJsonObject(raw: string | Record<string, unknown> | null): Record<string, unknown> {
  if (!raw) return {};
  if (typeof raw !== "string") return raw;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function extractRequestIp(request: Request): string | null {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 45);
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp ? realIp.slice(0, 45) : null;
}

async function insertAuditLog(
  conn: PoolConnection,
  input: {
    adminUserId: number;
    adminEmail: string;
    action: string;
    targetType: "user" | "project" | "system";
    targetId?: string | null;
    targetLabel?: string | null;
    metadata?: Record<string, unknown>;
    ipAddress?: string | null;
  }
): Promise<void> {
  await conn.execute(
    `INSERT INTO admin_audit_logs
       (admin_user_id, admin_email, action, target_type, target_id, target_label, metadata_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      input.adminUserId,
      input.adminEmail,
      input.action.slice(0, 80),
      input.targetType,
      input.targetId ? input.targetId.slice(0, 64) : null,
      input.targetLabel ? input.targetLabel.slice(0, 255) : null,
      input.metadata ? JSON.stringify(input.metadata) : null,
      input.ipAddress ? input.ipAddress.slice(0, 45) : null,
    ]
  );
}

function mapAdminUserRow(row: AdminUserRow): AdminUserItem {
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    projectCount: Number(row.project_count ?? 0),
    fileCount: Number(row.file_count ?? 0),
    analysisCount: Number(row.analysis_count ?? 0),
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

function mapAdminProjectRow(row: AdminProjectRow): AdminProjectItem {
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
    ownerId: Number(row.owner_id),
    ownerName: row.owner_name,
    ownerEmail: row.owner_email,
    fileCount: Number(row.file_count ?? 0),
    totalSizeBytes: Number(row.total_size_bytes ?? 0),
    analysisCount: Number(row.analysis_count ?? 0),
    docRunCount: Number(row.doc_run_count ?? 0),
    exportCount: Number(row.export_count ?? 0),
    lastAnalyzedAt: row.last_analyzed_at ? new Date(row.last_analyzed_at).toISOString() : null,
    latestAnalysisStatus: row.latest_analysis_status ?? null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function getAdminDashboardStats(): Promise<AdminDashboardStats> {
  const rows = await queryRows<StatsRow>(
    `SELECT
       (SELECT COUNT(*) FROM users) AS total_users,
       (SELECT COUNT(*) FROM users WHERE role = 'admin') AS total_admins,
       (SELECT COUNT(*) FROM users WHERE is_active = TRUE) AS active_users,
       (SELECT COUNT(*) FROM users WHERE is_active = FALSE) AS inactive_users,
       (SELECT COUNT(*) FROM projects) AS total_projects,
       (SELECT COUNT(*) FROM source_files) AS total_source_files,
       (SELECT COALESCE(SUM(size_bytes), 0) FROM source_files) AS total_code_bytes,
       (SELECT COUNT(*) FROM analysis_sessions) AS total_analyses,
       (SELECT COUNT(*) FROM analysis_sessions WHERE status IN ('completed', 'partial')) AS completed_analyses,
       (SELECT COUNT(*) FROM analysis_sessions WHERE status = 'failed') AS failed_analyses,
       (SELECT COUNT(*) FROM generated_docs) AS total_docs,
       (SELECT COUNT(*) FROM generated_diagrams) AS total_diagrams,
       (SELECT COUNT(*) FROM documentation_exports) AS total_exports`
  );
  const r = rows[0];
  return {
    totalUsers: Number(r?.total_users ?? 0),
    totalAdmins: Number(r?.total_admins ?? 0),
    activeUsers: Number(r?.active_users ?? 0),
    inactiveUsers: Number(r?.inactive_users ?? 0),
    totalProjects: Number(r?.total_projects ?? 0),
    totalSourceFiles: Number(r?.total_source_files ?? 0),
    totalCodeBytes: Number(r?.total_code_bytes ?? 0),
    totalAnalyses: Number(r?.total_analyses ?? 0),
    completedAnalyses: Number(r?.completed_analyses ?? 0),
    failedAnalyses: Number(r?.failed_analyses ?? 0),
    totalDocs: Number(r?.total_docs ?? 0),
    totalDiagrams: Number(r?.total_diagrams ?? 0),
    totalExports: Number(r?.total_exports ?? 0),
  };
}

export async function listRecentAdminActivity(limit = 12): Promise<AdminActivityItem[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const rows = await queryRows<ActivityRow>(
    `SELECT
       a.id, a.user_id, u.name AS user_name, u.email AS user_email,
       a.action, a.description, p.name AS project_name, a.created_at
     FROM activity_logs a
     INNER JOIN users u ON u.id = a.user_id
     LEFT JOIN projects p ON p.id = a.project_id
     ORDER BY a.created_at DESC
     LIMIT ${safeLimit}`
  );
  return rows.map((row) => ({
    id: Number(row.id),
    userId: Number(row.user_id),
    userName: row.user_name,
    userEmail: row.user_email,
    action: row.action,
    description: row.description,
    projectName: row.project_name,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function listAdminUsers(input: {
  q?: string;
  role?: "all" | UserRole;
  status?: "all" | "active" | "inactive";
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<AdminUserItem>> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const pageSize = Math.max(5, Math.min(100, Math.floor(input.pageSize ?? 15)));
  const offset = (page - 1) * pageSize;

  const conditions: string[] = [];
  const params: SqlParam[] = [];

  const q = input.q?.trim();
  if (q) {
    conditions.push("(u.name LIKE ? OR u.email LIKE ?)");
    params.push(`%${q}%`, `%${q}%`);
  }
  if (input.role && input.role !== "all") {
    conditions.push("u.role = ?");
    params.push(input.role);
  }
  if (input.status === "active") {
    conditions.push("u.is_active = TRUE");
  } else if (input.status === "inactive") {
    conditions.push("u.is_active = FALSE");
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRows = await queryRows<CountRow>(
    `SELECT COUNT(*) AS cnt FROM users u ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const rows = await queryRows<AdminUserRow>(
    `SELECT
       u.id, u.name, u.email, u.role, u.is_active, u.last_login_at, u.created_at, u.updated_at,
       (SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id) AS project_count,
       (SELECT COUNT(*) FROM source_files sf INNER JOIN projects p ON p.id = sf.project_id WHERE p.user_id = u.id) AS file_count,
       (SELECT COUNT(*) FROM analysis_sessions a WHERE a.triggered_by = u.id) AS analysis_count
     FROM users u
     ${whereSql}
     ORDER BY u.created_at DESC
     LIMIT ${pageSize} OFFSET ${offset}`,
    params
  );

  return {
    items: rows.map(mapAdminUserRow),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getAdminUserDetail(userId: number): Promise<AdminUserDetail | null> {
  const rows = await queryRows<AdminUserRow>(
    `SELECT
       u.id, u.name, u.email, u.role, u.is_active, u.last_login_at, u.created_at, u.updated_at,
       (SELECT COUNT(*) FROM projects p WHERE p.user_id = u.id) AS project_count,
       (SELECT COUNT(*) FROM source_files sf INNER JOIN projects p ON p.id = sf.project_id WHERE p.user_id = u.id) AS file_count,
       (SELECT COUNT(*) FROM analysis_sessions a WHERE a.triggered_by = u.id) AS analysis_count
     FROM users u
     WHERE u.id = ?
     LIMIT 1`,
    [userId]
  );
  if (rows.length === 0) return null;

  interface ExtraCountsRow extends RowDataPacket {
    doc_run_count: number;
    export_count: number;
    active_session_count: number;
  }
  interface RecentProjectRow extends RowDataPacket {
    public_id: string;
    name: string;
    primary_language: string;
    status: ProjectStatus;
    file_count: number;
    updated_at: Date;
  }

  const [extraRows, projRows] = await Promise.all([
    queryRows<ExtraCountsRow>(
      `SELECT
         (SELECT COUNT(*) FROM documentation_runs WHERE triggered_by = ?) AS doc_run_count,
         (SELECT COUNT(*) FROM documentation_exports WHERE user_id = ?) AS export_count,
         (SELECT COUNT(*) FROM sessions WHERE user_id = ? AND expires_at > UTC_TIMESTAMP()) AS active_session_count`,
      [userId, userId, userId]
    ),
    queryRows<RecentProjectRow>(
      `SELECT
         p.public_id, p.name, p.primary_language, p.status,
         (SELECT COUNT(*) FROM source_files sf WHERE sf.project_id = p.id) AS file_count,
         p.updated_at
       FROM projects p
       WHERE p.user_id = ?
       ORDER BY p.updated_at DESC
       LIMIT 10`,
      [userId]
    ),
  ]);

  const extra = extraRows[0];
  return {
    ...mapAdminUserRow(rows[0]),
    docRunCount: Number(extra?.doc_run_count ?? 0),
    exportCount: Number(extra?.export_count ?? 0),
    activeSessionCount: Number(extra?.active_session_count ?? 0),
    recentProjects: projRows.map((p) => ({
      publicId: p.public_id,
      name: p.name,
      primaryLanguage: p.primary_language,
      status: p.status,
      fileCount: Number(p.file_count ?? 0),
      updatedAt: new Date(p.updated_at).toISOString(),
    })),
  };
}

interface TargetUserLockRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: number | boolean;
}

export async function updateAdminUserAccount(input: {
  targetUserId: number;
  role?: UserRole;
  isActive?: boolean;
  actorAdmin: { id: number; email: string };
  ipAddress: string | null;
}): Promise<AdminUserItem> {
  await withTransaction(async (conn) => {
    const [targetRows] = await conn.execute<TargetUserLockRow[]>(
      `SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
      [input.targetUserId]
    );
    const target = targetRows[0];
    if (!target) {
      throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
    }

    const currentRole = target.role;
    const currentActive = Boolean(target.is_active);
    const nextRole = input.role ?? currentRole;
    const nextActive = input.isActive ?? currentActive;

    // Safeguard: never let an admin deactivate themselves
    if (target.id === input.actorAdmin.id && !nextActive) {
      throw new AppError(
        "You cannot deactivate your own administrator account.",
        400,
        "CANNOT_SELF_DEACTIVATE"
      );
    }

    // Safeguard: lock active admins and prevent demoting/deactivating the last active admin
    const isLosingActiveAdmin =
      currentRole === "admin" && currentActive && (nextRole !== "admin" || !nextActive);

    if (isLosingActiveAdmin) {
      const [activeAdminRows] = await conn.execute<CountRow[]>(
        `SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = TRUE FOR UPDATE`
      );
      if (Number(activeAdminRows[0]?.cnt ?? 0) <= 1) {
        throw new AppError(
          "Cannot demote or deactivate the last active administrator.",
          409,
          "LAST_ADMIN_PROTECTED"
        );
      }
    }

    if (nextRole !== currentRole || nextActive !== currentActive) {
      await conn.execute(
        `UPDATE users SET role = ?, is_active = ? WHERE id = ?`,
        [nextRole, nextActive ? 1 : 0, target.id]
      );
    }

    if (currentActive && !nextActive) {
      await conn.execute(`DELETE FROM sessions WHERE user_id = ?`, [target.id]);
    }

    if (nextRole !== currentRole) {
      await insertAuditLog(conn, {
        adminUserId: input.actorAdmin.id,
        adminEmail: input.actorAdmin.email,
        action: "user_role_changed",
        targetType: "user",
        targetId: String(target.id),
        targetLabel: target.email,
        metadata: { previousRole: currentRole, newRole: nextRole },
        ipAddress: input.ipAddress,
      });
    }

    if (nextActive !== currentActive) {
      await insertAuditLog(conn, {
        adminUserId: input.actorAdmin.id,
        adminEmail: input.actorAdmin.email,
        action: nextActive ? "user_activated" : "user_deactivated",
        targetType: "user",
        targetId: String(target.id),
        targetLabel: target.email,
        metadata: { previousActive: currentActive, newActive: nextActive },
        ipAddress: input.ipAddress,
      });
    }
  });

  const detail = await getAdminUserDetail(input.targetUserId);
  if (!detail) {
    throw new AppError("User updated but could not be reloaded.", 500, "USER_READ_FAILED");
  }
  return detail;
}

export async function deleteAdminUserAccount(input: {
  targetUserId: number;
  actorAdmin: { id: number; email: string };
  ipAddress: string | null;
}): Promise<void> {
  await withTransaction(async (conn) => {
    const [targetRows] = await conn.execute<TargetUserLockRow[]>(
      `SELECT id, name, email, role, is_active FROM users WHERE id = ? LIMIT 1 FOR UPDATE`,
      [input.targetUserId]
    );
    const target = targetRows[0];
    if (!target) {
      throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
    }

    if (target.id === input.actorAdmin.id) {
      throw new AppError(
        "Administrators cannot delete their own account from user management.",
        400,
        "CANNOT_SELF_DELETE"
      );
    }

    if (target.role === "admin" && Boolean(target.is_active)) {
      const [activeAdminRows] = await conn.execute<CountRow[]>(
        `SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin' AND is_active = TRUE FOR UPDATE`
      );
      if (Number(activeAdminRows[0]?.cnt ?? 0) <= 1) {
        throw new AppError(
          "Cannot delete the last active administrator account.",
          409,
          "LAST_ADMIN_PROTECTED"
        );
      }
    }

    const [projCountRows] = await conn.execute<CountRow[]>(
      `SELECT COUNT(*) AS cnt FROM projects WHERE user_id = ?`,
      [target.id]
    );

    await insertAuditLog(conn, {
      adminUserId: input.actorAdmin.id,
      adminEmail: input.actorAdmin.email,
      action: "user_deleted",
      targetType: "user",
      targetId: String(target.id),
      targetLabel: target.email,
      metadata: {
        deletedName: target.name,
        deletedRole: target.role,
        deletedProjectCount: Number(projCountRows[0]?.cnt ?? 0),
      },
      ipAddress: input.ipAddress,
    });

    await conn.execute<ResultSetHeader>(`DELETE FROM users WHERE id = ?`, [target.id]);
  });
}

export async function listAdminProjects(input: {
  q?: string;
  language?: string;
  status?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<AdminProjectItem>> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const pageSize = Math.max(5, Math.min(100, Math.floor(input.pageSize ?? 15)));
  const offset = (page - 1) * pageSize;

  const conditions: string[] = [];
  const params: SqlParam[] = [];

  const q = input.q?.trim();
  if (q) {
    conditions.push("(p.name LIKE ? OR u.email LIKE ? OR u.name LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (input.language && input.language !== "all") {
    conditions.push("p.primary_language = ?");
    params.push(input.language);
  }
  if (input.status && input.status !== "all") {
    conditions.push("p.status = ?");
    params.push(input.status);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRows = await queryRows<CountRow>(
    `SELECT COUNT(*) AS cnt
     FROM projects p
     INNER JOIN users u ON u.id = p.user_id
     ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const rows = await queryRows<AdminProjectRow>(
    `SELECT
       p.id, p.public_id, p.name, p.description, p.primary_language, p.project_type,
       p.tech_stack, p.version_label, p.status, p.last_analyzed_at, p.created_at, p.updated_at,
       u.id AS owner_id, u.name AS owner_name, u.email AS owner_email,
       (SELECT COUNT(*) FROM source_files sf WHERE sf.project_id = p.id) AS file_count,
       (SELECT COALESCE(SUM(sf.size_bytes), 0) FROM source_files sf WHERE sf.project_id = p.id) AS total_size_bytes,
       (SELECT COUNT(*) FROM analysis_sessions a WHERE a.project_id = p.id) AS analysis_count,
       (SELECT COUNT(*) FROM documentation_runs dr WHERE dr.project_id = p.id) AS doc_run_count,
       (SELECT COUNT(*) FROM documentation_exports e WHERE e.project_id = p.id) AS export_count,
       (SELECT a.status FROM analysis_sessions a WHERE a.project_id = p.id ORDER BY a.created_at DESC LIMIT 1) AS latest_analysis_status
     FROM projects p
     INNER JOIN users u ON u.id = p.user_id
     ${whereSql}
     ORDER BY p.updated_at DESC
     LIMIT ${pageSize} OFFSET ${offset}`,
    params
  );

  return {
    items: rows.map(mapAdminProjectRow),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

export async function getAdminProjectDetail(
  projectPublicId: string
): Promise<AdminProjectDetail | null> {
  const rows = await queryRows<AdminProjectRow>(
    `SELECT
       p.id, p.public_id, p.name, p.description, p.primary_language, p.project_type,
       p.tech_stack, p.version_label, p.status, p.last_analyzed_at, p.created_at, p.updated_at,
       u.id AS owner_id, u.name AS owner_name, u.email AS owner_email,
       (SELECT COUNT(*) FROM source_files sf WHERE sf.project_id = p.id) AS file_count,
       (SELECT COALESCE(SUM(sf.size_bytes), 0) FROM source_files sf WHERE sf.project_id = p.id) AS total_size_bytes,
       (SELECT COUNT(*) FROM analysis_sessions a WHERE a.project_id = p.id) AS analysis_count,
       (SELECT COUNT(*) FROM documentation_runs dr WHERE dr.project_id = p.id) AS doc_run_count,
       (SELECT COUNT(*) FROM documentation_exports e WHERE e.project_id = p.id) AS export_count,
       (SELECT a.status FROM analysis_sessions a WHERE a.project_id = p.id ORDER BY a.created_at DESC LIMIT 1) AS latest_analysis_status
     FROM projects p
     INNER JOIN users u ON u.id = p.user_id
     WHERE p.public_id = ?
     LIMIT 1`,
    [projectPublicId]
  );
  if (rows.length === 0) return null;
  const project = mapAdminProjectRow(rows[0]);

  interface RecentAnalysisRow extends RowDataPacket {
    public_id: string;
    status: string;
    total_files: number;
    analyzed_files: number;
    failed_files: number;
    created_at: Date;
  }
  interface RecentDocRow extends RowDataPacket {
    public_id: string;
    status: string;
    doc_count: number;
    diagram_count: number;
    created_at: Date;
  }
  interface RecentExportRow extends RowDataPacket {
    public_id: string;
    export_format: string;
    status: string;
    size_bytes: number;
    created_at: Date;
  }

  const [analyses, docs, exportsList] = await Promise.all([
    queryRows<RecentAnalysisRow>(
      `SELECT public_id, status, total_files, analyzed_files, failed_files, created_at
       FROM analysis_sessions WHERE project_id = ? ORDER BY created_at DESC LIMIT 10`,
      [project.id]
    ),
    queryRows<RecentDocRow>(
      `SELECT public_id, status, doc_count, diagram_count, created_at
       FROM documentation_runs WHERE project_id = ? ORDER BY created_at DESC LIMIT 10`,
      [project.id]
    ),
    queryRows<RecentExportRow>(
      `SELECT public_id, export_format, status, size_bytes, created_at
       FROM documentation_exports WHERE project_id = ? ORDER BY created_at DESC LIMIT 10`,
      [project.id]
    ),
  ]);

  return {
    ...project,
    recentAnalyses: analyses.map((a) => ({
      publicId: a.public_id,
      status: a.status,
      totalFiles: Number(a.total_files),
      analyzedFiles: Number(a.analyzed_files),
      failedFiles: Number(a.failed_files),
      createdAt: new Date(a.created_at).toISOString(),
    })),
    recentDocRuns: docs.map((d) => ({
      publicId: d.public_id,
      status: d.status,
      docCount: Number(d.doc_count),
      diagramCount: Number(d.diagram_count),
      createdAt: new Date(d.created_at).toISOString(),
    })),
    recentExports: exportsList.map((e) => ({
      publicId: e.public_id,
      exportFormat: e.export_format,
      status: e.status,
      sizeBytes: Number(e.size_bytes),
      createdAt: new Date(e.created_at).toISOString(),
    })),
  };
}

export async function deleteAdminProject(input: {
  projectPublicId: string;
  actorAdmin: { id: number; email: string };
  ipAddress: string | null;
}): Promise<boolean> {
  return withTransaction(async (conn) => {
    interface ProjectLockRow extends RowDataPacket {
      id: number;
      public_id: string;
      name: string;
      owner_email: string;
      file_count: number;
    }
    const [rows] = await conn.execute<ProjectLockRow[]>(
      `SELECT p.id, p.public_id, p.name, u.email AS owner_email,
              (SELECT COUNT(*) FROM source_files sf WHERE sf.project_id = p.id) AS file_count
       FROM projects p
       INNER JOIN users u ON u.id = p.user_id
       WHERE p.public_id = ?
       LIMIT 1 FOR UPDATE`,
      [input.projectPublicId]
    );
    const target = rows[0];
    if (!target) return false;

    await insertAuditLog(conn, {
      adminUserId: input.actorAdmin.id,
      adminEmail: input.actorAdmin.email,
      action: "project_deleted",
      targetType: "project",
      targetId: target.public_id,
      targetLabel: target.name,
      metadata: {
        ownerEmail: target.owner_email,
        fileCount: Number(target.file_count ?? 0),
      },
      ipAddress: input.ipAddress,
    });

    await conn.execute<ResultSetHeader>(`DELETE FROM projects WHERE id = ?`, [target.id]);
    return true;
  });
}

export async function getAdminMonitoringOverview(): Promise<AdminMonitoringOverview> {
  interface StatusCountRow extends RowDataPacket {
    status: string;
    cnt: number;
  }
  interface FormatCountRow extends RowDataPacket {
    export_format: string;
    cnt: number;
  }
  interface MonAnalysisRow extends RowDataPacket {
    public_id: string;
    project_public_id: string;
    project_name: string;
    owner_email: string;
    status: string;
    total_files: number;
    analyzed_files: number;
    failed_files: number;
    created_at: Date;
    completed_at: Date | null;
  }
  interface MonDocRow extends RowDataPacket {
    public_id: string;
    project_public_id: string;
    project_name: string;
    owner_email: string;
    status: string;
    doc_count: number;
    diagram_count: number;
    created_at: Date;
    completed_at: Date | null;
  }
  interface MonExportRow extends RowDataPacket {
    public_id: string;
    project_public_id: string;
    project_name: string;
    owner_email: string;
    export_format: string;
    status: string;
    size_bytes: number;
    created_at: Date;
  }

  const [aCounts, dCounts, eCounts, recentA, recentD, recentE] = await Promise.all([
    queryRows<StatusCountRow>(
      `SELECT status, COUNT(*) AS cnt FROM analysis_sessions GROUP BY status`
    ),
    queryRows<StatusCountRow>(
      `SELECT status, COUNT(*) AS cnt FROM documentation_runs GROUP BY status`
    ),
    queryRows<FormatCountRow>(
      `SELECT export_format, COUNT(*) AS cnt FROM documentation_exports GROUP BY export_format`
    ),
    queryRows<MonAnalysisRow>(
      `SELECT a.public_id, p.public_id AS project_public_id, p.name AS project_name,
              u.email AS owner_email, a.status, a.total_files, a.analyzed_files, a.failed_files,
              a.created_at, a.completed_at
       FROM analysis_sessions a
       INNER JOIN projects p ON p.id = a.project_id
       INNER JOIN users u ON u.id = p.user_id
       ORDER BY a.created_at DESC
       LIMIT 30`
    ),
    queryRows<MonDocRow>(
      `SELECT dr.public_id, p.public_id AS project_public_id, p.name AS project_name,
              u.email AS owner_email, dr.status, dr.doc_count, dr.diagram_count,
              dr.created_at, dr.completed_at
       FROM documentation_runs dr
       INNER JOIN projects p ON p.id = dr.project_id
       INNER JOIN users u ON u.id = p.user_id
       ORDER BY dr.created_at DESC
       LIMIT 30`
    ),
    queryRows<MonExportRow>(
      `SELECT e.public_id, p.public_id AS project_public_id, p.name AS project_name,
              u.email AS owner_email, e.export_format, e.status, e.size_bytes, e.created_at
       FROM documentation_exports e
       INNER JOIN projects p ON p.id = e.project_id
       INNER JOIN users u ON u.id = p.user_id
       ORDER BY e.created_at DESC
       LIMIT 30`
    ),
  ]);

  return {
    analysisStatusCounts: aCounts.map((r) => ({ status: r.status, count: Number(r.cnt) })),
    docStatusCounts: dCounts.map((r) => ({ status: r.status, count: Number(r.cnt) })),
    exportFormatCounts: eCounts.map((r) => ({ format: r.export_format, count: Number(r.cnt) })),
    recentAnalyses: recentA.map((a) => ({
      publicId: a.public_id,
      projectPublicId: a.project_public_id,
      projectName: a.project_name,
      ownerEmail: a.owner_email,
      status: a.status,
      totalFiles: Number(a.total_files),
      analyzedFiles: Number(a.analyzed_files),
      failedFiles: Number(a.failed_files),
      createdAt: new Date(a.created_at).toISOString(),
      completedAt: a.completed_at ? new Date(a.completed_at).toISOString() : null,
    })),
    recentDocRuns: recentD.map((d) => ({
      publicId: d.public_id,
      projectPublicId: d.project_public_id,
      projectName: d.project_name,
      ownerEmail: d.owner_email,
      status: d.status,
      docCount: Number(d.doc_count),
      diagramCount: Number(d.diagram_count),
      createdAt: new Date(d.created_at).toISOString(),
      completedAt: d.completed_at ? new Date(d.completed_at).toISOString() : null,
    })),
    recentExports: recentE.map((e) => ({
      publicId: e.public_id,
      projectPublicId: e.project_public_id,
      projectName: e.project_name,
      ownerEmail: e.owner_email,
      exportFormat: e.export_format,
      status: e.status,
      sizeBytes: Number(e.size_bytes),
      createdAt: new Date(e.created_at).toISOString(),
    })),
  };
}

export async function listAdminAuditLogs(input: {
  q?: string;
  action?: string;
  page?: number;
  pageSize?: number;
}): Promise<PaginatedResult<AdminAuditLogItem>> {
  const page = Math.max(1, Math.floor(input.page ?? 1));
  const pageSize = Math.max(5, Math.min(100, Math.floor(input.pageSize ?? 20)));
  const offset = (page - 1) * pageSize;

  const conditions: string[] = [];
  const params: SqlParam[] = [];

  const q = input.q?.trim();
  if (q) {
    conditions.push("(admin_email LIKE ? OR target_label LIKE ? OR action LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (input.action && input.action !== "all") {
    conditions.push("action = ?");
    params.push(input.action);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

  const countRows = await queryRows<CountRow>(
    `SELECT COUNT(*) AS cnt FROM admin_audit_logs ${whereSql}`,
    params
  );
  const total = Number(countRows[0]?.cnt ?? 0);

  const rows = await queryRows<AuditLogRow>(
    `SELECT id, admin_user_id, admin_email, action, target_type, target_id,
            target_label, metadata_json, ip_address, created_at
     FROM admin_audit_logs
     ${whereSql}
     ORDER BY created_at DESC
     LIMIT ${pageSize} OFFSET ${offset}`,
    params
  );

  return {
    items: rows.map((row) => ({
      id: Number(row.id),
      adminUserId: row.admin_user_id !== null ? Number(row.admin_user_id) : null,
      adminEmail: row.admin_email,
      action: row.action,
      targetType: row.target_type,
      targetId: row.target_id,
      targetLabel: row.target_label,
      metadata: parseJsonObject(row.metadata_json),
      ipAddress: row.ip_address,
      createdAt: new Date(row.created_at).toISOString(),
    })),
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
  };
}
