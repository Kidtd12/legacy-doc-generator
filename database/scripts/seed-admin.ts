import { z } from "zod";
import { hashPassword } from "@/lib/auth/password";
import { executeSql, getPool, queryRows } from "@/lib/db/pool";
import type { RowDataPacket } from "mysql2/promise";

const bootstrapEnvSchema = z.object({
  INITIAL_ADMIN_NAME: z
    .string()
    .trim()
    .min(2, "INITIAL_ADMIN_NAME must be at least 2 characters.")
    .max(120)
    .default("System Administrator"),
  INITIAL_ADMIN_EMAIL: z
    .string()
    .trim()
    .toLowerCase()
    .email("INITIAL_ADMIN_EMAIL must be a valid email address.")
    .max(255),
  INITIAL_ADMIN_PASSWORD: z
    .string()
    .min(10, "INITIAL_ADMIN_PASSWORD must be at least 10 characters.")
    .max(128)
    .regex(/[a-zA-Z]/, "INITIAL_ADMIN_PASSWORD must include at least one letter.")
    .regex(/[0-9]/, "INITIAL_ADMIN_PASSWORD must include at least one number."),
});

interface ExistingUserRow extends RowDataPacket {
  id: number;
  email: string;
  role: "user" | "admin";
  is_active: number;
}

/**
 * Secure, idempotent admin bootstrap script.
 * Reads credentials strictly from environment variables (never hardcoded).
 *
 * Usage:
 *   Set INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, and INITIAL_ADMIN_PASSWORD
 *   in .env.local (or the process environment), then run:
 *     npm run db:seed:admin
 */
async function seedInitialAdmin(): Promise<void> {
  const pool = getPool();

  try {
    const parsed = bootstrapEnvSchema.safeParse({
      INITIAL_ADMIN_NAME: process.env.INITIAL_ADMIN_NAME || "System Administrator",
      INITIAL_ADMIN_EMAIL: process.env.INITIAL_ADMIN_EMAIL,
      INITIAL_ADMIN_PASSWORD: process.env.INITIAL_ADMIN_PASSWORD,
    });

    if (!parsed.success) {
      const messages = parsed.error.issues.map((i) => `  - ${i.message}`).join("\n");
      throw new Error(
        `Missing or invalid admin bootstrap environment variables:\n${messages}\n` +
          `Set INITIAL_ADMIN_EMAIL and INITIAL_ADMIN_PASSWORD (min 10 chars, letter + number) in .env.local or your shell environment.`
      );
    }

    const { INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, INITIAL_ADMIN_PASSWORD } = parsed.data;

    const existingRows = await queryRows<ExistingUserRow>(
      `SELECT id, email, role, is_active FROM users WHERE email = ? LIMIT 1`,
      [INITIAL_ADMIN_EMAIL]
    );

    if (existingRows.length > 0) {
      const existing = existingRows[0];
      if (existing.role === "admin" && Boolean(existing.is_active)) {
        console.log(
          `Admin account already exists for ${INITIAL_ADMIN_EMAIL} (id=${existing.id}). No changes made.`
        );
        return;
      }
      throw new Error(
        `A user record already exists for ${INITIAL_ADMIN_EMAIL} (role=${existing.role}, active=${Boolean(existing.is_active)}). ` +
          `Refusing to overwrite an existing account automatically. Use a unique email or promote explicitly via an existing admin.`
      );
    }

    const passwordHash = await hashPassword(INITIAL_ADMIN_PASSWORD);
    const result = await executeSql(
      `INSERT INTO users (name, email, password_hash, role, is_active)
       VALUES (?, ?, ?, 'admin', TRUE)`,
      [INITIAL_ADMIN_NAME, INITIAL_ADMIN_EMAIL, passwordHash]
    );

    const newAdminId = Number(result.insertId);
    await executeSql(
      `INSERT INTO admin_audit_logs
         (admin_user_id, admin_email, action, target_type, target_id, target_label, metadata_json)
       VALUES (?, ?, 'admin_bootstrapped', 'user', ?, ?, ?)`,
      [
        newAdminId,
        INITIAL_ADMIN_EMAIL,
        String(newAdminId),
        INITIAL_ADMIN_EMAIL,
        JSON.stringify({ source: "cli:seed-admin" }),
      ]
    );

    console.log(`Initial administrator account created successfully: ${INITIAL_ADMIN_EMAIL} (id=${newAdminId}).`);
    console.log("Tip: Remove INITIAL_ADMIN_PASSWORD from .env.local or shell history after setup.");
  } finally {
    await pool.end();
  }
}

seedInitialAdmin().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Failed to initialize admin account.");
  process.exit(1);
});
