import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { toApiErrorResponse } from "@/lib/errors";
import { listDocRunsForUser } from "@/lib/db/repositories/documentation";

export async function GET() {
  try {
    const session = await requireApiSession();
    const runs = await listDocRunsForUser(session.user.id, 50);
    return NextResponse.json({ runs });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
