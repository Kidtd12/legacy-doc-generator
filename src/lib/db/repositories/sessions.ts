import type { RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows } from "@/lib/db/pool";
import type { PublicUser, UserRole } from "@/types/domain";

interface SessionUserRow extends RowDataPacket {
  session_id: number;
  expires_at: Date;
  user_id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: number | boolean;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface AuthenticatedSession {
  sessionId: number;
  expiresAt: string;
  user: PublicUser;
}

export async function createSessionRecord(input: {
  userId: number;
  tokenHash: string;
  expiresAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
}): Promise<number> {
  const result = await executeSql(
    `INSERT INTO sessions (user_id, token_hash, expires_at, ip_address, user_agent)
     VALUES (?, ?, ?, ?, ?)`,
    [
      input.userId,
      input.tokenHash,
      input.expiresAt,
      input.ipAddress ? input.ipAddress.slice(0, 45) : null,
      input.userAgent ? input.userAgent.slice(0, 255) : null,
    ]
  );
  return Number(result.insertId);
}

export async function findActiveSessionByTokenHash(
  tokenHash: string
): Promise<AuthenticatedSession | null> {
  const rows = await queryRows<SessionUserRow>(
    `SELECT
       s.id AS session_id,
       s.expires_at,
       u.id AS user_id,
       u.name,
       u.email,
       u.role,
       u.is_active,
       u.last_login_at,
       u.created_at,
       u.updated_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.expires_at > UTC_TIMESTAMP()
       AND u.is_active = TRUE
     LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    sessionId: Number(row.session_id),
    expiresAt: new Date(row.expires_at).toISOString(),
    user: {
      id: Number(row.user_id),
      name: row.name,
      email: row.email,
      role: row.role,
      isActive: Boolean(row.is_active),
      lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    },
  };
}

export async function deleteSessionByTokenHash(tokenHash: string): Promise<void> {
  await executeSql(`DELETE FROM sessions WHERE token_hash = ?`, [tokenHash]);
}

export async function deleteAllUserSessions(
  userId: number,
  exceptSessionId?: number
): Promise<void> {
  if (exceptSessionId !== undefined) {
    await executeSql(`DELETE FROM sessions WHERE user_id = ? AND id <> ?`, [
      userId,
      exceptSessionId,
    ]);
    return;
  }
  await executeSql(`DELETE FROM sessions WHERE user_id = ?`, [userId]);
}

export async function deleteExpiredSessions(): Promise<void> {
  await executeSql(`DELETE FROM sessions WHERE expires_at <= UTC_TIMESTAMP()`);
}
