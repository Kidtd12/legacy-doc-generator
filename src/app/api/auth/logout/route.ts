import { NextResponse } from "next/server";
import { toApiErrorResponse } from "@/lib/errors";
import { destroyCurrentSession } from "@/lib/auth/session";

export async function POST() {
  try {
    await destroyCurrentSession();
    return NextResponse.json({ ok: true });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
