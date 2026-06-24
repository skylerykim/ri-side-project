import { NextRequest, NextResponse } from "next/server";
import { listCriteria, updateCriteria } from "@/lib/criteria/store";
import { requireRole } from "@/lib/auth/session";
import { errorResponse } from "@/lib/http";

export async function GET() {
  try {
    requireRole(["chemist", "admin"]);
    return NextResponse.json({ criteria: await listCriteria() });
  } catch (err) {
    return errorResponse(err);
  }
}

// Administrators update acceptance limits without a code change.
export async function PUT(req: NextRequest) {
  try {
    const session = requireRole(["admin"]);
    const body = await req.json().catch(() => ({}));
    const { methodCode, ...patch } = body;
    if (!methodCode) {
      return NextResponse.json({ error: "methodCode is required." }, { status: 400 });
    }
    const updated = await updateCriteria(methodCode, patch, session.username);
    return NextResponse.json({ criteria: updated });
  } catch (err) {
    return errorResponse(err);
  }
}
