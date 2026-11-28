// Session cookie and token helpers for routes that touch a user's off-chain data.
import "server-only";
import { cookies } from "next/headers";
import { issueToken, readToken, type Session } from "@siope/adapters/auth";

export const SESSION_COOKIE = "siope_session";
const DEV_SECRET = "siope-local-dev-secret-change-me";

export function sessionSecret(): string {
  const s = process.env.SESSION_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("SESSION_SECRET must be set in production");
  return s || DEV_SECRET; // an empty SESSION_SECRET= line counts as unset
}

export async function currentSession(): Promise<Session | null> {
  return readToken(sessionSecret(), (await cookies()).get(SESSION_COOKIE)?.value);
}

/** Server tools get the session token as a parameter (the voice platform calls us, not the browser). */
export function sessionFromToken(token: string | undefined): Promise<Session | null> {
  return readToken(sessionSecret(), token);
}

/** Sets the session cookie (wallet or Pollar sign-in alike) and returns the token for server tools. */
export async function startSession(session: Session): Promise<string> {
  const token = await issueToken(sessionSecret(), session);
  (await cookies()).set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 86_400, path: "/" });
  return token;
}
