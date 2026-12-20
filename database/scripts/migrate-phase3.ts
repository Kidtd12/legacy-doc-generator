import type { RowDataPacket } from "mysql2/promise";
import { getPool } from "@/lib/db/pool";
import { getServerEnv } from "@/lib/env";

interface ColumnCountRow extends RowDataPacket {
  cnt: number;
}

async function columnExists(
  dbName: string,
  tableName: string,
  columnName: string
): Promise<boolean> {
  const pool = getPool();
  const [rows] = await pool.execute<ColumnCountRow[]>(
    `SELECT COUNT(*) AS cnt
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    [dbName, tableName, columnName]
  );
  return Number(rows[0]?.cnt ?? 0) > 0;
}

async function addColumnIfMissing(
  dbName: string,
  tableName: string,
  columnName: string,
  definitionSql: string
): Promise<boolean> {
  const exists = await columnExists(dbName, tableName, columnName);
  if (exists) return false;
  const pool = getPool();
  await pool.execute(`ALTER TABLE \`${tableName}\` ADD COLUMN \`${columnName}\` ${definitionSql}`);
  return true;
}

/**
 * Idempotent Phase 3 schema migration.
 * Preserves all existing tables and data; only adds optional metadata columns if missing.
 */
async function runPhase3Migration(): Promise<void> {
  const env = getServerEnv();
  const dbName = env.DB_NAME;

  const additions = [
    {
      table: "projects",
      column: "project_type",
      sql: "VARCHAR(40) NOT NULL DEFAULT 'web_app' AFTER primary_language",
    },
    {
      table: "projects",
      column: "tech_stack",
      sql: "VARCHAR(255) NULL AFTER project_type",
    },
    {
      table: "projects",
      column: "version_label",
      sql: "VARCHAR(64) NULL AFTER tech_stack",
    },
    {
      table: "source_files",
      column: "mime_type",
      sql: "VARCHAR(128) NULL AFTER language",
    },
  ];

  let addedCount = 0;
  for (const item of additions) {
    const added = await addColumnIfMissing(dbName, item.table, item.column, item.sql);
    console.log(
      added
        ? `Added column ${item.table}.${item.column}`
        : `Column ${item.table}.${item.column} already exists (skipped)`
    );
    if (added) addedCount++;
  }

  console.log(`Phase 3 migration complete (${addedCount} column(s) added).`);
  await getPool().end();
}

runPhase3Migration().catch((error: unknown) => {
  console.error("Phase 3 migration failed:", error);
  process.exit(1);
});
