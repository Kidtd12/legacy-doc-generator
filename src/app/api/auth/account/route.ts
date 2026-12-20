import { NextResponse } from "next/server";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { requireApiSession } from "@/lib/auth/dal";
import { deleteAccountSchema } from "@/lib/validation/auth";
import { verifyPassword } from "@/lib/auth/password";
import { clearSessionCookie } from "@/lib/auth/session";
import { deleteUserById, findUserWithPasswordById } from "@/lib/db/repositories/users";

export async function DELETE(request: Request) {
  try {
    const session = await requireApiSession();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = deleteAccountSchema.parse(body);
    const userRecord = await findUserWithPasswordById(session.user.id);
    if (!userRecord) {
      throw new AppError("Account not found.", 404, "NOT_FOUND");
    }

    const validPassword = await verifyPassword(input.password, userRecord.passwordHash);
    if (!validPassword) {
      throw new AppError("Password is incorrect.", 400, "INVALID_PASSWORD", {
        password: ["Password is incorrect."],
      });
    }

    await deleteUserById(session.user.id);
    await clearSessionCookie();

    return NextResponse.json({ ok: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
