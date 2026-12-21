import { NextResponse } from "next/server";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { requireApiSession } from "@/lib/auth/dal";
import { changePasswordSchema } from "@/lib/validation/auth";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { findUserWithPasswordById, updateUserPassword } from "@/lib/db/repositories/users";
import { deleteAllUserSessions } from "@/lib/db/repositories/sessions";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function PATCH(request: Request) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    enforceRateLimit(request, { name: "auth:password", limit: 10, windowMs: 60_000 }, session.user.id);
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = changePasswordSchema.parse(body);
    const userRecord = await findUserWithPasswordById(session.user.id);
    if (!userRecord) {
      throw new AppError("Account not found.", 404, "NOT_FOUND");
    }

    const currentValid = await verifyPassword(input.currentPassword, userRecord.passwordHash);
    if (!currentValid) {
      throw new AppError("Current password is incorrect.", 400, "INVALID_PASSWORD", {
        currentPassword: ["Current password is incorrect."],
      });
    }

    const nextHash = await hashPassword(input.newPassword);
    await updateUserPassword(session.user.id, nextHash);
    // Revoke all other active sessions for this user after password change.
    await deleteAllUserSessions(session.user.id, session.sessionId);

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
