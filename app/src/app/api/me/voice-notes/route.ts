// The signed-in wallet's payout voice notes, each with a short-lived signed URL (the bucket is private).
// With a Supabase session the rows are read as that user, so row level security picks them.
import { asUser, ownVoiceNotes } from "@siope/adapters/records";
import { deps } from "@/lib/server/deps";
import { currentSession } from "@/lib/server/session";

export async function GET() {
  const session = await currentSession();
  if (!session) return Response.json({ error: "Sign in with your wallet first." }, { status: 401 });
  const { records, store } = deps();
  if (!records) return Response.json({ error: "Voice note history needs Supabase on this deployment." }, { status: 503 });
  const url = process.env.SUPABASE_URL!;
  const anon = process.env.SUPABASE_ANON_KEY;
  const rows = session.sb && anon ? await ownVoiceNotes(asUser(url, anon, session.sb)) : await records.voiceNotesOf(session.wallet);
  const notes = await Promise.all(rows.map(async (r) => ({ ...r, url: await store.url(r.path) })));
  return Response.json({ wallet: session.wallet, notes });
}
