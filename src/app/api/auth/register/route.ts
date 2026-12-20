import { NextResponse } from "next/server";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { registerSchema } from "@/lib/validation/auth";
import { hashPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { createUser, findUserByEmail } from "@/lib/db/repositories/users";
import { recordActivity } from "@/lib/db/repositories/activity";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  try {
    enforceSameOrigin(request);
    enforceRateLimit(request, { name: "auth:register", limit: 10, windowMs: 60_000 });
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }

    const input = registerSchema.parse(body);
    const existing = await findUserByEmail(input.email);
    if (existing) {
      throw new AppError("An account with this email already exists.", 409, "EMAIL_EXISTS", {
        email: ["An account with this email already exists."],
      });
    }

    const passwordHash = await hashPassword(input.password);
    const user = await createUser({
      name: input.name,
      email: input.email,
      passwordHash,
      role: "user",
    });

    await createSession(user.id);
    await recordActivity({
      userId: user.id,
      action: "account_created",
      description: "Created developer account",
    }).catch(() => undefined);

    return NextResponse.json({ user }, { status: 201 });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
