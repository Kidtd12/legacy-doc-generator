import type { RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows } from "@/lib/db/pool";
import type { ActivityLogItem } from "@/types/domain";

interface ActivityRow extends RowDataPacket {
  id: number;
  action: string;
  description: string;
  project_public_id: string | null;
  project_name: string | null;
  created_at: Date;
}

export async function recordActivity(input: {
  userId: number;
  projectId?: number | null;
  action: string;
  description: string;
  metadata?: Record<string, unknown> | null;
}): Promise<void> {
  await executeSql(
    `INSERT INTO activity_logs (user_id, project_id, action, description, metadata_json)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.userId,
      input.projectId ?? null,
      input.action.slice(0, 64),
      input.description.slice(0, 255),
      input.metadata ? JSON.stringify(input.metadata) : null,
    ]
  );
}

export async function listRecentActivityForUser(
  userId: number,
  limit = 10
): Promise<ActivityLogItem[]> {
  const safeLimit = Math.max(1, Math.min(50, Math.floor(limit)));
  const rows = await queryRows<ActivityRow>(
    `SELECT
       a.id,
       a.action,
       a.description,
       p.public_id AS project_public_id,
       p.name AS project_name,
       a.created_at
     FROM activity_logs a
     LEFT JOIN projects p ON p.id = a.project_id
     WHERE a.user_id = ?
     ORDER BY a.created_at DESC
     LIMIT ${safeLimit}`,
    [userId]
  );

  return rows.map((row) => ({
    id: Number(row.id),
    action: row.action,
    description: row.description,
    projectPublicId: row.project_public_id,
    projectName: row.project_name,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}
