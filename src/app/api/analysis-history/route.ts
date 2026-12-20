import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { toApiErrorResponse } from "@/lib/errors";
import { listAnalysisSessionsForUser } from "@/lib/db/repositories/analysis";

export async function GET() {
  try {
    const session = await requireApiSession();
    const sessions = await listAnalysisSessionsForUser(session.user.id, 50);
    return NextResponse.json({ sessions });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
