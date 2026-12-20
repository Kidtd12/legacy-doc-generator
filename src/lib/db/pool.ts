import mysql, {
  type Pool,
  type PoolConnection,
  type ResultSetHeader,
  type RowDataPacket,
} from "mysql2/promise";
import { getServerEnv } from "@/lib/env";

export type SqlParam = string | number | boolean | bigint | Date | Buffer | null;

const globalForMysql = globalThis as unknown as {
  __mysqlPool?: Pool;
};

/**
 * Returns a singleton mysql2/promise connection pool.
 * Cached on globalThis in development so HMR reloads do not leak connections.
 */
export function getPool(): Pool {
  if (!globalForMysql.__mysqlPool) {
    const env = getServerEnv();
    globalForMysql.__mysqlPool = mysql.createPool({
      host: env.DB_HOST,
      port: env.DB_PORT,
      user: env.DB_USER,
      password: env.DB_PASSWORD,
      database: env.DB_NAME,
      waitForConnections: true,
      connectionLimit: env.DB_CONNECTION_LIMIT,
      queueLimit: 0,
      timezone: "Z",
      namedPlaceholders: false,
      ssl: env.DB_SSL ? { rejectUnauthorized: true } : undefined,
    });
  }

  return globalForMysql.__mysqlPool;
}

export async function queryRows<T extends RowDataPacket>(
  sql: string,
  params: ReadonlyArray<SqlParam> = []
): Promise<T[]> {
  const pool = getPool();
  const [rows] = await pool.execute<T[]>(sql, [...params]);
  return rows;
}

export async function executeSql(
  sql: string,
  params: ReadonlyArray<SqlParam> = []
): Promise<ResultSetHeader> {
  const pool = getPool();
  const [result] = await pool.execute<ResultSetHeader>(sql, [...params]);
  return result;
}

export async function withTransaction<T>(
  work: (connection: PoolConnection) => Promise<T>
): Promise<T> {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

export async function pingDatabase(): Promise<boolean> {
  const rows = await queryRows<RowDataPacket>("SELECT 1 AS ok");
  return rows.length === 1;
}
