// Pollar sign-in: the browser sends its Pollar access token; Pollar's server API confirms it and the
// user's Pollar Solana wallet gets the same session cookie as a wallet sign-in.
import { pollarFromEnv } from "@siope/adapters/pollar";
import { startSession } from "@/lib/server/session";

export async function POST(req: Request) {
  const auth = pollarFromEnv();
  if (!auth) return Response.json({ error: "Pollar sign-in is not configured." }, { status: 503 });
  const { token } = (await req.json().catch(() => ({}))) as { token?: string };
  if (!token) return Response.json({ error: "missing token" }, { status: 400 });
  try {
    const session = await auth.verify(token);
    return Response.json({ wallet: session.wallet, token: await startSession(session) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 401 });
  }
}
