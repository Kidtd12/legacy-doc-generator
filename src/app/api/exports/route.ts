import { NextResponse } from "next/server";
import { requireApiSession } from "@/lib/auth/dal";
import { listExportsForUser } from "@/lib/db/repositories/exports";
import { toApiErrorResponse } from "@/lib/errors";

export async function GET() {
  try {
    const session = await requireApiSession();
    const exportsList = await listExportsForUser(session.user.id, 100);
    return NextResponse.json({ exports: exportsList });
  } catch (error) {
    return toApiErrorResponse(error);
  }
}
