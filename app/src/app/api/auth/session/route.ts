import { cookies } from "next/headers";
import { SESSION_COOKIE, currentSession } from "@/lib/server/session";

// The browser's current sign-in (wallet or Pollar), restored after a reload. The token is the one sign-in
// already returned to this page; the helper passes it to the voice tools.
export async function GET() {
  const session = await currentSession();
  if (!session) return Response.json({ error: "not signed in" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const token = (await cookies()).get(SESSION_COOKIE)?.value ?? "";
  return Response.json({ wallet: session.wallet, token }, { headers: { "Cache-Control": "no-store" } });
}
