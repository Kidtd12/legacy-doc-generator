import { getPool } from "@/lib/db/pool";

/**
 * Safe, idempotent Phase 6 migration.
 * Creates documentation_exports and documentation_export_files tables.
 * Preserves all Phase 1–5 tables and data.
 */
async function runPhase6Migration(): Promise<void> {
  const pool = getPool();

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS documentation_exports (
      id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
      public_id CHAR(36) NOT NULL,
      project_id BIGINT UNSIGNED NOT NULL,
      documentation_run_db_id BIGINT UNSIGNED NULL,
      documentation_run_public_id CHAR(36) NOT NULL,
      user_id BIGINT UNSIGNED NOT NULL,
      export_format ENUM('markdown', 'pdf', 'zip') NOT NULL,
      selected_sections_json JSON NULL,
      include_diagrams BOOLEAN NOT NULL DEFAULT TRUE,
      status ENUM('pending', 'generating', 'completed', 'failed') NOT NULL DEFAULT 'pending',
      filename VARCHAR(255) NOT NULL,
      mime_type VARCHAR(128) NOT NULL,
      size_bytes INT UNSIGNED NOT NULL DEFAULT 0,
      sha256_hash CHAR(64) NULL,
      error_message TEXT NULL,
      warnings_json JSON NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      completed_at DATETIME NULL,
      UNIQUE KEY uq_exports_public_id (public_id),
      KEY idx_exports_project_created (project_id, created_at),
      KEY idx_exports_user_created (user_id, created_at),
      KEY idx_exports_doc_run (documentation_run_db_id),
      CONSTRAINT fk_exports_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
      CONSTRAINT fk_exports_doc_run FOREIGN KEY (documentation_run_db_id) REFERENCES documentation_runs(id) ON DELETE SET NULL,
      CONSTRAINT fk_exports_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log("Ensured documentation_exports table exists");

  await pool.execute(`
    CREATE TABLE IF NOT EXISTS documentation_export_files (
      export_id BIGINT UNSIGNED PRIMARY KEY,
      content LONGBLOB NOT NULL,
      CONSTRAINT fk_export_files_export FOREIGN KEY (export_id) REFERENCES documentation_exports(id) ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  console.log("Ensured documentation_export_files table exists");

  console.log("Phase 6 migration complete.");
  await pool.end();
}

runPhase6Migration().catch((error: unknown) => {
  console.error("Phase 6 migration failed:", error);
  process.exit(1);
});
