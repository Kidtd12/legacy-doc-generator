import { NextResponse } from "next/server";
import { requireApiAdmin } from "@/lib/auth/dal";
import {
  deleteAdminUserAccount,
  extractRequestIp,
  getAdminUserDetail,
  updateAdminUserAccount,
} from "@/lib/db/repositories/admin";
import { AppError, toApiErrorResponse } from "@/lib/errors";
import { enforceSameOrigin } from "@/lib/security/csrf";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { adminUserIdSchema, updateAdminUserBodySchema } from "@/lib/validation/admin";

type RouteContext = { params: Promise<{ userId: string }> };

function parseUserId(raw: string): number {
  const parsed = adminUserIdSchema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("Invalid user identifier.", 400, "INVALID_USER_ID");
  }
  return parsed.data;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireApiAdmin();
    const { userId } = await context.params;
    const validId = parseUserId(userId);

    const user = await getAdminUserDetail(validId);
    if (!user) {
      throw new AppError("User account not found.", 404, "USER_NOT_FOUND");
    }

    return NextResponse.json({ user });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiAdmin();
    enforceRateLimit(request, { name: "admin:users:update", limit: 30, windowMs: 60_000 }, session.user.id);

    const { userId } = await context.params;
    const validId = parseUserId(userId);

    const rawBody: unknown = await request.json().catch(() => null);
    if (!rawBody || typeof rawBody !== "object") {
      throw new AppError("Invalid JSON request body.", 400, "INVALID_JSON");
    }
    const parsed = updateAdminUserBodySchema.parse(rawBody);

    const updated = await updateAdminUserAccount({
      targetUserId: validId,
      role: parsed.role,
      isActive: parsed.isActive,
      actorAdmin: { id: session.user.id, email: session.user.email },
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ user: updated });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  try {
    enforceSameOrigin(request);
    const session = await requireApiAdmin();
    enforceRateLimit(request, { name: "admin:users:delete", limit: 20, windowMs: 60_000 }, session.user.id);

    const { userId } = await context.params;
    const validId = parseUserId(userId);

    await deleteAdminUserAccount({
      targetUserId: validId,
      actorAdmin: { id: session.user.id, email: session.user.email },
      ipAddress: extractRequestIp(request),
    });

    return NextResponse.json({ deleted: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
