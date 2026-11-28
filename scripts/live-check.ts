// Live checks against the real services (costs a few TTS characters; no devnet transactions).
//   bun run live:check voice   payout voice note: ElevenLabs TTS -> private voice-notes bucket -> signed URL -> same bytes; second call cached
//   bun run live:check auth    SIWS signed locally with two .keys wallets -> Supabase session -> owner-only rows (needs `bun run db setup` first)
import { signBytes, type KeyPairSigner } from "@solana/kit";
import { SupabaseAuth } from "@siope/adapters/auth";
import { asUser, ownVoiceNotes, SupabaseRecords } from "@siope/adapters/records";
import { loadSigner } from "@siope/adapters/solana/rpc";
import { SupabaseStore } from "@siope/adapters/store";
import { voiceFromEnv } from "@siope/adapters/voice";
import { voiceNote } from "@siope/core/flows/payout";
import { siwsMessage } from "@siope/core/model/siws";

const ROOT = new URL("../", import.meta.url).pathname;
const env = (n: string) => process.env[n] ?? (() => { throw new Error(`Set ${n} in .env`); })();
const ok = (cond: boolean, what: string) => {
  if (!cond) throw new Error(`FAILED: ${what}`);
  console.info(`ok  ${what}`);
};

async function voice(): Promise<void> {
  const synth = voiceFromEnv();
  if (!synth) throw new Error("Set ELEVENLABS_API_KEY and ELEVENLABS_VOICE_ID");
  let spoken = 0;
  const counted = { speak: (t: string) => (spoken++, synth.speak(t)) };
  const store = new SupabaseStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), "voice-notes", true);
  // Unique amount so the first call really hits ElevenLabs.
  const amount = BigInt(Date.now() % 1000) * 1_000_000n + 1_000_000n;
  const first = await voiceNote({ voice: counted, store }, "Kapurthala", amount);
  const res = await fetch(first.url);
  const bytes = new Uint8Array(await res.arrayBuffer());
  ok(res.ok && res.headers.get("content-type") === "audio/mpeg", `signed URL serves audio/mpeg (${first.path})`);
  ok(bytes.length > 8_000 && (bytes[0] === 0x49 || bytes[0] === 0xff), `MP3 is ${bytes.length} bytes with an MP3 header`);
  const publicUrl = `${env("SUPABASE_URL")}/storage/v1/object/public/voice-notes/${first.path}`;
  ok((await fetch(publicUrl)).status >= 400, "the same object has no public URL (private bucket)");
  const again = await voiceNote({ voice: counted, store }, "Kapurthala", amount);
  ok(spoken === 1 && again.path === first.path, "same text served from the bucket, not synthesised again");
}

async function signIn(auth: SupabaseAuth, signer: KeyPairSigner) {
  const domain = "localhost:3000";
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const message = siwsMessage({ domain, address: signer.address, nonce, issuedAt: new Date().toISOString() });
  const signature = new Uint8Array(await signBytes(signer.keyPair.privateKey, new TextEncoder().encode(message)));
  return auth.verify(message, signature, { domain, nonce });
}

async function authAndRls(): Promise<void> {
  const url = env("SUPABASE_URL");
  const anon = env("SUPABASE_ANON_KEY");
  const auth = new SupabaseAuth(url, anon);
  const [owner, other] = await Promise.all([loadSigner(`${ROOT}.keys/e2e-worker.json`), loadSigner(`${ROOT}.keys/attestor-1.json`)]);
  const a = await signIn(auth, owner);
  ok(a.wallet === owner.address && Boolean(a.sb), "owner: SIWS verified, Supabase session issued");
  const b = await signIn(auth, other);
  ok(b.wallet === other.address && Boolean(b.sb), "other wallet: Supabase session issued");

  const records = new SupabaseRecords(url, env("SUPABASE_SERVICE_ROLE_KEY"));
  const signature = `live-check-${Date.now()}`;
  await records.recordPayout({ signature, policy: "live-check", event: signature, holder: owner.address, amount: 1n, replay: true, voicePath: "voice/live-check.mp3", voiceText: "live check" });
  ok(true, "server (service role) wrote a claim + voice note for the owner");

  const mine = (await ownVoiceNotes(asUser(url, anon, a.sb!))).filter((r) => r.policy === "live-check");
  ok(mine.length > 0, `owner reads own voice notes (${mine.length})`);
  const theirs = (await ownVoiceNotes(asUser(url, anon, b.sb!))).filter((r) => r.policy === "live-check");
  ok(theirs.length === 0, "other wallet reads none of the owner's voice notes");
  const claimsAsOther = await asUser(url, anon, b.sb!).from("claims").select("signature").eq("signature", signature);
  ok(!claimsAsOther.error && claimsAsOther.data.length === 0, "other wallet cannot read the owner's claim");
  const forged = await asUser(url, anon, b.sb!).from("claims").insert({ signature: `${signature}-x`, policy: "x", event: "x", holder: owner.address, amount: "1" });
  ok(Boolean(forged.error), `other wallet cannot insert a claim in the owner's name (${forged.error?.code ?? "?"})`);
  const ownInsert = await asUser(url, anon, a.sb!).from("voice_notes").insert({ holder: owner.address, policy: "x", path: "x", text: "x" });
  ok(Boolean(ownInsert.error), "users never write rows directly (server only)");
  const anonRead = await asUser(url, anon, anon).from("voice_notes").select("id").limit(1);
  ok(!anonRead.error && anonRead.data.length === 0, "anon reads no personal rows");
  const pub = await asUser(url, anon, anon).from("sflc_shutdowns").select("tracker_id", { count: "exact", head: true });
  ok(!pub.error, `anon reads the public dataset (${pub.count ?? 0} rows; run \`bun run db load\` to fill)`);
  await records.deleteClaim(signature);
}

if (import.meta.main) {
  const what = process.argv[2];
  if (what === "voice") await voice();
  else if (what === "auth") await authAndRls();
  else throw new Error("usage: bun run live:check voice|auth");
}
