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
 * Safe, idempotent Phase 4 migration.
 * Preserves all existing tables and data while extending ENUMs and adding AST metadata columns.
 */
async function runPhase4Migration(): Promise<void> {
  const env = getServerEnv();
  const dbName = env.DB_NAME;
  const pool = getPool();

  // 1. Extend code_components ENUM & metadata columns
  await pool.execute(
    `ALTER TABLE code_components
     MODIFY COLUMN component_type
     ENUM('class','interface','type_alias','enum','namespace','property','function','method','constructor','arrow_function','function_expression')
     NOT NULL`
  );
  console.log("Ensured code_components.component_type ENUM includes Phase 4 types");

  const componentCols = [
    ["is_generator", "BOOLEAN NOT NULL DEFAULT FALSE AFTER is_async"],
    ["is_abstract", "BOOLEAN NOT NULL DEFAULT FALSE AFTER is_static"],
    ["start_column", "INT UNSIGNED NOT NULL DEFAULT 1 AFTER start_line"],
    ["end_column", "INT UNSIGNED NOT NULL DEFAULT 1 AFTER end_line"],
    ["nesting_path_json", "JSON NULL AFTER parent_component_id"],
  ] as const;

  for (const [col, def] of componentCols) {
    const added = await addColumnIfMissing(dbName, "code_components", col, def);
    console.log(added ? `Added code_components.${col}` : `Skipped code_components.${col} (exists)`);
  }

  // 2. Extend component_relationships ENUM & allow file-level source edges
  await pool.execute(
    `ALTER TABLE component_relationships
     MODIFY COLUMN relationship_type
     ENUM('extends','implements','calls','imports','uses','contains','instantiates','references')
     NOT NULL`
  );
  await pool.execute(
    `ALTER TABLE component_relationships
     MODIFY COLUMN source_component_id BIGINT UNSIGNED NULL`
  );
  console.log("Ensured component_relationships ENUM and nullable source_component_id");

  const relCols = [
    ["source_name", "VARCHAR(255) NULL AFTER source_component_id"],
    ["source_kind", "VARCHAR(32) NULL AFTER source_name"],
    ["is_resolved", "BOOLEAN NOT NULL DEFAULT TRUE AFTER relationship_type"],
    ["line_number", "INT UNSIGNED NOT NULL DEFAULT 1 AFTER is_resolved"],
  ] as const;

  for (const [col, def] of relCols) {
    const added = await addColumnIfMissing(dbName, "component_relationships", col, def);
    console.log(added ? `Added component_relationships.${col}` : `Skipped component_relationships.${col} (exists)`);
  }

  // 3. Extend api_endpoints with handler_name, middlewares_json, is_dynamic, end_line
  const apiCols = [
    ["handler_name", "VARCHAR(255) NULL AFTER handler_component_id"],
    ["middlewares_json", "JSON NULL AFTER params_json"],
    ["is_dynamic", "BOOLEAN NOT NULL DEFAULT FALSE AFTER route_path"],
    ["end_line", "INT UNSIGNED NOT NULL DEFAULT 1 AFTER start_line"],
  ] as const;

  for (const [col, def] of apiCols) {
    const added = await addColumnIfMissing(dbName, "api_endpoints", col, def);
    console.log(added ? `Added api_endpoints.${col}` : `Skipped api_endpoints.${col} (exists)`);
  }

  // 4. Add structured errors_json column to analysis_sessions
  const addedErr = await addColumnIfMissing(
    dbName,
    "analysis_sessions",
    "errors_json",
    "JSON NULL AFTER error_summary"
  );
  console.log(addedErr ? "Added analysis_sessions.errors_json" : "Skipped analysis_sessions.errors_json (exists)");

  console.log("Phase 4 migration complete.");
  await pool.end();
}

runPhase4Migration().catch((error: unknown) => {
  console.error("Phase 4 migration failed:", error);
  process.exit(1);
});
