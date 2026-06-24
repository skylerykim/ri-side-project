import { NextRequest, NextResponse } from "next/server";
import { authenticate, setSessionCookie } from "@/lib/auth/session";

export async function POST(req: NextRequest) {
  const { username, password } = await req.json().catch(() => ({}));
  const session = authenticate(username ?? "", password ?? "");
  if (!session) {
    return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
  }
  setSessionCookie(session);
  return NextResponse.json({ session });
}
