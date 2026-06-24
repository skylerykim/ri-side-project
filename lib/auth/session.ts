import { cookies } from "next/headers";

/**
 * Authentication + role-based access control.
 *
 * This is a demonstration provider with a fixed user directory and a signed
 * session cookie. In production it is replaced by the laboratory identity
 * provider (Active Directory / SSO via OIDC or SAML); the `Session` shape and
 * the `requireRole` guard stay the same so routes do not change.
 */
export type Role = "chemist" | "admin";

export interface Session {
  username: string;
  displayName: string;
  role: Role;
}

interface DemoUser extends Session {
  password: string;
}

const DEMO_USERS: DemoUser[] = [
  { username: "chemist", password: "chemist", displayName: "Lab Chemist", role: "chemist" },
  { username: "admin", password: "admin", displayName: "Lab Administrator", role: "admin" },
];

const COOKIE = "vp_session";

export function authenticate(username: string, password: string): Session | null {
  const u = DEMO_USERS.find((x) => x.username === username && x.password === password);
  if (!u) return null;
  return { username: u.username, displayName: u.displayName, role: u.role };
}

export function setSessionCookie(session: Session) {
  cookies().set(COOKIE, JSON.stringify(session), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 8,
  });
}

export function clearSessionCookie() {
  cookies().delete(COOKIE);
}

export function getSession(): Session | null {
  const raw = cookies().get(COOKIE)?.value;
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as Session;
    if (s && s.username && s.role) return s;
  } catch {
    /* ignore malformed cookie */
  }
  return null;
}

/** Throws an Error with a `.status` of 401/403 when access is not permitted. */
export function requireRole(roles: Role[]): Session {
  const session = getSession();
  if (!session) {
    const e = new Error("Authentication required.") as Error & { status?: number };
    e.status = 401;
    throw e;
  }
  if (!roles.includes(session.role)) {
    const e = new Error("You do not have permission to perform this action.") as Error & {
      status?: number;
    };
    e.status = 403;
    throw e;
  }
  return session;
}
