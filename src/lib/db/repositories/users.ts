import type { RowDataPacket } from "mysql2/promise";
import { executeSql, queryRows } from "@/lib/db/pool";
import type { PublicUser, UserRole } from "@/types/domain";

interface UserRow extends RowDataPacket {
  id: number;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  is_active: number | boolean;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface UserWithPassword {
  id: number;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function toPublicUser(row: UserRow): PublicUser {
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    role: row.role,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function findUserByEmail(email: string): Promise<UserWithPassword | null> {
  const rows = await queryRows<UserRow>(
    `SELECT id, name, email, password_hash, role, is_active, last_login_at, created_at, updated_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email.toLowerCase()]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function findUserById(id: number): Promise<PublicUser | null> {
  const rows = await queryRows<UserRow>(
    `SELECT id, name, email, password_hash, role, is_active, last_login_at, created_at, updated_at
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [id]
  );

  return rows.length > 0 ? toPublicUser(rows[0]) : null;
}

export async function findUserWithPasswordById(id: number): Promise<UserWithPassword | null> {
  const rows = await queryRows<UserRow>(
    `SELECT id, name, email, password_hash, role, is_active, last_login_at, created_at, updated_at
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [id]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    id: Number(row.id),
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    isActive: Boolean(row.is_active),
    lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
    createdAt: new Date(row.created_at).toISOString(),
    updatedAt: new Date(row.updated_at).toISOString(),
  };
}

export async function createUser(input: {
  name: string;
  email: string;
  passwordHash: string;
  role?: UserRole;
}): Promise<PublicUser> {
  const result = await executeSql(
    `INSERT INTO users (name, email, password_hash, role)
     VALUES (?, ?, ?, ?)`,
    [input.name, input.email.toLowerCase(), input.passwordHash, input.role ?? "user"]
  );

  const created = await findUserById(Number(result.insertId));
  if (!created) {
    throw new Error("Failed to load newly created user.");
  }
  return created;
}

export async function updateUserProfile(
  id: number,
  input: { name: string; email: string }
): Promise<PublicUser | null> {
  await executeSql(
    `UPDATE users
     SET name = ?, email = ?
     WHERE id = ?`,
    [input.name, input.email.toLowerCase(), id]
  );

  return findUserById(id);
}

export async function updateUserPassword(id: number, passwordHash: string): Promise<void> {
  await executeSql(
    `UPDATE users
     SET password_hash = ?
     WHERE id = ?`,
    [passwordHash, id]
  );
}

export async function updateUserLastLogin(id: number): Promise<void> {
  await executeSql(`UPDATE users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?`, [id]);
}

export async function deleteUserById(id: number): Promise<void> {
  await executeSql(`DELETE FROM users WHERE id = ?`, [id]);
}
