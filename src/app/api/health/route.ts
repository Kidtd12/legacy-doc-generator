import { NextResponse } from "next/server";
import { pingDatabase } from "@/lib/db/pool";

export async function GET() {
  try {
    const dbOk = await pingDatabase();
    return NextResponse.json({
      status: dbOk ? "ok" : "degraded",
      database: dbOk ? "connected" : "unreachable",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("[Health Check] Database unreachable:", error);
    return NextResponse.json(
      {
        status: "degraded",
        database: "unreachable",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
