import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

function getEnv(name: string, fallback = ""): string {
  return process.env[name] ?? fallback;
}

async function initDatabase(): Promise<void> {
  const host = getEnv("DB_HOST", "127.0.0.1");
  const port = Number(getEnv("DB_PORT", "3306"));
  const user = getEnv("DB_USER", "root");
  const password = getEnv("DB_PASSWORD", "");
  const dbName = getEnv("DB_NAME", "legacy_doc_generator");

  if (!/^[a-zA-Z0-9_]+$/.test(dbName)) {
    throw new Error(`Invalid DB_NAME "${dbName}". Use letters, numbers, and underscores only.`);
  }

  const schemaPath = path.resolve(process.cwd(), "database", "schema.sql");
  let schemaSql = fs.readFileSync(schemaPath, "utf8");

  // Allow overriding database name via DB_NAME env var.
  schemaSql = schemaSql.replaceAll("`legacy_doc_generator`", `\`${dbName}\``);

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password,
    multipleStatements: true,
    ssl: getEnv("DB_SSL") === "true" ? { rejectUnauthorized: true } : undefined,
  });

  try {
    console.log(`Applying schema from ${schemaPath} to ${host}:${port}/${dbName}...`);
    await connection.query(schemaSql);
    console.log("Database schema initialized successfully.");
  } finally {
    await connection.end();
  }
}

initDatabase().catch((error: unknown) => {
  console.error("Failed to initialize database:", error);
  process.exit(1);
});
