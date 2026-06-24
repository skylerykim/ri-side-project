import { NextRequest, NextResponse } from "next/server";
import { requireRole } from "@/lib/auth/session";
import { runValidation } from "@/lib/service/validationService";
import { errorResponse } from "@/lib/http";

export async function POST(req: NextRequest) {
  try {
    const session = requireRole(["chemist", "admin"]);
    const { sampleId } = await req.json().catch(() => ({}));
    if (!sampleId) {
      return NextResponse.json({ error: "sampleId is required." }, { status: 400 });
    }
    const out = await runValidation(String(sampleId), session);
    return NextResponse.json(out);
  } catch (err) {
    return errorResponse(err);
  }
}
