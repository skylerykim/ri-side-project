import { NextRequest, NextResponse } from "next/server";
import { searchAudit } from "@/lib/audit/store";
import { requireRole } from "@/lib/auth/session";
import { errorResponse } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    requireRole(["chemist", "admin"]);
    const term = req.nextUrl.searchParams.get("term") ?? "";
    const records = await searchAudit({ term, limit: 100 });
    return NextResponse.json({ records });
  } catch (err) {
    return errorResponse(err);
  }
}
