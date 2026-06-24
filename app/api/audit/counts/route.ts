import { NextResponse } from "next/server";
import { getRunCounts } from "@/lib/audit/store";
import { requireRole } from "@/lib/auth/session";
import { errorResponse } from "@/lib/http";

// Per-sample validation run counts, used to flag and count prior runs in the UI.
export async function GET() {
  try {
    requireRole(["chemist", "admin"]);
    return NextResponse.json({ counts: await getRunCounts() });
  } catch (err) {
    return errorResponse(err);
  }
}
