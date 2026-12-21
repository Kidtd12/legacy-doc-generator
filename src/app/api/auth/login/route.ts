import { NextResponse } from "next/server";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { loginSchema } from "@/lib/validation/auth";
import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { findUserByEmail, updateUserLastLogin } from "@/lib/db/repositories/users";
import { deleteExpiredSessions } from "@/lib/db/repositories/sessions";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  try {
    enforceSameOrigin(request);
    enforceRateLimit(request, { name: "auth:login", limit: 15, windowMs: 60_000 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = loginSchema.parse(body);
    const userRecord = await findUserByEmail(input.email);
    const validPassword = userRecord
      ? await verifyPassword(input.password, userRecord.passwordHash)
      : false;

    if (!userRecord || !validPassword) {
      throw new AppError("Invalid email or password.", 401, "INVALID_CREDENTIALS");
    }

    if (!userRecord.isActive) {
      throw new AppError(
        "Your account has been deactivated. Please contact an administrator.",
        403,
        "ACCOUNT_DEACTIVATED"
      );
    }

    // Best-effort opportunistic cleanup of expired sessions & login timestamp.
    await Promise.all([
      deleteExpiredSessions().catch(() => undefined),
      updateUserLastLogin(userRecord.id).catch(() => undefined),
    ]);
    await createSession(userRecord.id);

    return NextResponse.json({
      user: {
        id: userRecord.id,
        name: userRecord.name,
        email: userRecord.email,
        role: userRecord.role,
        isActive: userRecord.isActive,
        lastLoginAt: new Date().toISOString(),
        createdAt: userRecord.createdAt,
        updatedAt: userRecord.updatedAt,
      },
    });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
