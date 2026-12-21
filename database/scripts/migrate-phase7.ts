import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "@/lib/db/pool";
import { getServerEnv } from "@/lib/env";

interface CountRow extends RowDataPacket {
  cnt: number;
}

async function columnExists(
  dbName: string,
  tableName: string,
  columnName: string
): Promise<boolean> {
  const [rows] = await getPool().execute<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, tableName, columnName]
  );
  return Number(rows[0]?.cnt ?? 0) > 0;
}

async function indexExists(
  dbName: string,
  tableName: string,
  indexName: string
): Promise<boolean> {
  const [rows] = await getPool().execute<CountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    [dbName, tableName, indexName]
  );
  return Number(rows[0]?.cnt ?? 0) > 0;
}

async function addColumnIfMissing(
  dbName: string,
  tableName: string,
  columnName: string,
  definitionSql: string
): Promise<boolean> {
  if (await columnExists(dbName, tableName, columnName)) return false;
  await getPool().execute(
    `ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definitionSql}`
  );
  return true;
}

/**
 * Safe, idempotent Phase 7 migration (RBAC & Admin Dashboard).
 * Preserves all Phase 1–6 tables and records.
 */
async function runPhase7Migration(): Promise<void> {
  const env = getServerEnv();
  const dbName = env.DB_NAME;
  const pool = getPool();

  // 1. Add account status & login tracking columns to users
  const addedActive = await addColumnIfMissing(
    dbName,
    "users",
    "is_active",
    "BOOLEAN NOT NULL DEFAULT TRUE AFTER `role`"
  );
  console.log(addedActive ? "Added users.is_active" : "Skipped users.is_active (exists)");

  const addedLastLogin = await addColumnIfMissing(
    dbName,
    "users",
    "last_login_at",
    "DATETIME NULL AFTER `is_active`"
  );
  console.log(
    addedLastLogin ? "Added users.last_login_at" : "Skipped users.last_login_at (exists)"
  );

  if (!(await indexExists(dbName, "users", "idx_users_role_active"))) {
    await pool.execute("ALTER TABLE `users` ADD KEY `idx_users_role_active` (`role`, `is_active`)");
    console.log("Added index idx_users_role_active on users");
  } else {
    console.log("Skipped idx_users_role_active (exists)");
  }

  // 2. Create admin_audit_logs table for tracking administrative actions
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      admin_user_id BIGINT UNSIGNED NULL,
      admin_email VARCHAR(255) NOT NULL,
      action VARCHAR(80) NOT NULL,
      target_type VARCHAR(40) NOT NULL,
      target_id VARCHAR(64) NULL,
      target_label VARCHAR(255) NULL,
      metadata_json JSON NULL,
      ip_address VARCHAR(45) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      KEY idx_admin_audit_created (created_at),
      KEY idx_admin_audit_admin (admin_user_id),
      KEY idx_admin_audit_action (action),
      KEY idx_admin_audit_target (target_type, target_id),
      CONSTRAINT fk_admin_audit_user FOREIGN KEY (admin_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log("Ensured admin_audit_logs table exists");

  console.log("Phase 7 migration complete.");
  await pool.end();
}

runPhase7Migration().catch((error: unknown) => {
  console.error("Phase 7 migration failed:", error);
  process.exit(1);
});
