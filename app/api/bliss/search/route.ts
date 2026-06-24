import { NextRequest, NextResponse } from "next/server";
import { getBlissAdapter } from "@/lib/bliss";
import { requireRole } from "@/lib/auth/session";
import { errorResponse } from "@/lib/http";

export async function GET(req: NextRequest) {
  try {
    requireRole(["chemist", "admin"]);
    const term = req.nextUrl.searchParams.get("term") ?? "";
    const field = (req.nextUrl.searchParams.get("field") as
      | "sampleId"
      | "batchId"
      | "runId"
      | "any"
      | null) ?? "any";
    const bliss = getBlissAdapter();
    const samples = await bliss.searchSamples({ term, field, limit: 25 });
    return NextResponse.json({ samples, source: bliss.source });
  } catch (err) {
    return errorResponse(err);
  }
}
