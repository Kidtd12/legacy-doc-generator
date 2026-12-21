import { NextResponse } from "next/server";
import { toApiErrorResponse } from "@/lib/errors";
import { destroyCurrentSession } from "@/lib/auth/session";
import { enforceSameOrigin } from "@/lib/security/csrf";

export async function POST(request: Request) {
  try {
    enforceSameOrigin(request);
    await destroyCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
