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
 * Safe, idempotent Phase 5 migration.
 * Preserves all Phase 1–4 tables and data.
 */
async function runPhase5Migration(): Promise<void> {
  const env = getServerEnv();
  const dbName = env.DB_NAME;
  const pool = getPool();

  // 1. Create documentation_runs table for version history & status tracking
  await pool.execute(`
    CREATE TABLE IF NOT EXISTS documentation_runs (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      public_id CHAR(36) NOT NULL,
      project_id BIGINT UNSIGNED NOT NULL,
      analysis_session_id BIGINT UNSIGNED NOT NULL,
      triggered_by BIGINT UNSIGNED NOT NULL,
      status ENUM('pending', 'generating', 'completed', 'partial', 'failed') NOT NULL DEFAULT 'pending',
      selected_sections_json JSON NULL,
      doc_count INT UNSIGNED NOT NULL DEFAULT 0,
      diagram_count INT UNSIGNED NOT NULL DEFAULT 0,
      error_summary TEXT NULL,
      errors_json JSON NULL,
      warnings_json JSON NULL,
      completed_at DATETIME NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_doc_runs_public_id (public_id),
      KEY idx_doc_runs_project_created (project_id, created_at),
      KEY idx_doc_runs_analysis (analysis_session_id),
      CONSTRAINT fk_doc_runs_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      CONSTRAINT fk_doc_runs_analysis FOREIGN KEY (analysis_session_id) REFERENCES analysis_sessions(id) ON DELETE CASCADE,
      CONSTRAINT fk_doc_runs_user FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log("Ensured documentation_runs table exists");

  // 2. Extend generated_docs ENUM & tracking columns
  await pool.execute(`
    ALTER TABLE generated_docs
    MODIFY COLUMN scope_type
    ENUM('project_overview','architecture','file','class','interface','function','api_reference','dependency_report','relationships','structure_summary')
    NOT NULL
  `);
  for (const [col, def] of [
    ["generation_run_id", "CHAR(36) NULL AFTER analysis_session_id"],
    ["status", "ENUM('pending','generating','completed','partial','failed') NOT NULL DEFAULT 'completed' AFTER markdown_content"],
  ] as const) {
    const added = await addColumnIfMissing(dbName, "generated_docs", col, def);
    console.log(added ? `Added generated_docs.${col}` : `Skipped generated_docs.${col} (exists)`);
  }

  // 3. Extend generated_diagrams ENUM & tracking columns
  await pool.execute(`
    ALTER TABLE generated_diagrams
    MODIFY COLUMN diagram_type
    ENUM('class_diagram','dependency_graph','function_relationship','flowchart','architecture','api_relationship')
    NOT NULL
  `);
  for (const [col, def] of [
    ["generation_run_id", "CHAR(36) NULL AFTER analysis_session_id"],
    ["status", "ENUM('pending','generating','completed','partial','failed') NOT NULL DEFAULT 'completed' AFTER description"],
    ["updated_at", "TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER created_at"],
  ] as const) {
    const added = await addColumnIfMissing(dbName, "generated_diagrams", col, def);
    console.log(added ? `Added generated_diagrams.${col}` : `Skipped generated_diagrams.${col} (exists)`);
  }

  console.log("Phase 5 migration complete.");
  await pool.end();
}

runPhase5Migration().catch((error: unknown) => {
  console.error("Phase 5 migration failed:", error);
  process.exit(1);
});
