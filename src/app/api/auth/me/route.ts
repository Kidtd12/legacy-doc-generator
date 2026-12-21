import { NextResponse } from "next/server";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { requireApiSession } from "@/lib/auth/dal";
import { updateProfileSchema } from "@/lib/validation/auth";
import { findUserByEmail, updateUserProfile } from "@/lib/db/repositories/users";
import { enforceSameOrigin } from "@/lib/security/csrf";

export async function GET() {
  try {
    const session = await requireApiSession();
    return NextResponse.json({ user: session.user });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiSession();
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = updateProfileSchema.parse(body);
    if (input.email !== session.user.email) {
      const existing = await findUserByEmail(input.email);
      if (existing && existing.id !== session.user.id) {
        throw new AppError("That email is already in use by another account.", 409, "EMAIL_EXISTS", {
          email: ["That email is already in use by another account."],
        });
      }
    }

    const updated = await updateUserProfile(session.user.id, input);
    if (!updated) {
      throw new AppError("User account not found.", 404, "NOT_FOUND");
    }

    return NextResponse.json({ user: updated });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
