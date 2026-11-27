// Pay every policy in the district that overlaps a confirmed event, then leave a Hindi voice note.
import { daysToPay, overlapDays } from "../model/cover";
import { sha256, toHex } from "../model/evidence";
import { payoutVoiceText } from "../model/voice";
import { mapLimit } from "./concurrency";
import type { BlobStore, CoverReader, CoverWriter, Log, PolicyView, VoiceSynth } from "./interfaces";

export const CLAIM_CONCURRENCY = 4;

export type PayoutDeps = {
  reader: CoverReader;
  writer: CoverWriter;
  voice: VoiceSynth | null;
  store: BlobStore;
  maxDaysPerEvent: number;
  log: Log;
};

export type Payout = { policy: string; holder: string; amount: bigint; signature: string; voiceUrl: string; voicePath: string; voiceText: string };

export function payable(p: PolicyView, ev: { startTs: number; endTs: number }, maxDaysPerEvent: number): bigint {
  if (p.status !== "active") return 0n;
  const days = daysToPay(overlapDays(ev.startTs, ev.endTs, p.startTs, p.endTs), maxDaysPerEvent, p.days, p.paidDays);
  return p.dailyCover * BigInt(days);
}

export async function payEvent(
  deps: PayoutDeps,
  ev: { event: string; districtCode: number; district: string; startTs: number; endTs: number },
): Promise<Payout[]> {
  const policies = await deps.reader.policiesInDistrict(ev.districtCode);
  const due = policies.filter((p) => payable(p, ev, deps.maxDaysPerEvent) > 0n);
  const claimed = await Promise.all(due.map((p) => deps.reader.hasReceipt(p.address, ev.event)));
  const open = due.filter((_, i) => !claimed[i]);
  // Claims are independent transactions: a few in flight at once, kept low for public RPC rate limits.
  return mapLimit(open, CLAIM_CONCURRENCY, async (p) => {
    const amount = payable(p, ev, deps.maxDaysPerEvent);
    const signature = await deps.writer.claim(p, ev.event);
    const voice = await voiceNote(deps, ev.district, amount);
    deps.log.info("paid", { policy: p.address, amount: amount.toString(), signature });
    return { policy: p.address, holder: p.holder, amount, signature, voiceUrl: voice.url, voicePath: voice.path, voiceText: voice.text };
  });
}

/**
 * Hindi voice note for a payout, stored once per distinct text (path = sha256 of the text), so the same
 * words are never paid for twice. Without a voice provider the script text is saved instead.
 */
export async function voiceNote(deps: Pick<PayoutDeps, "voice" | "store">, district: string, amount: bigint): Promise<{ url: string; path: string; text: string }> {
  const text = payoutVoiceText(district, amount);
  const hash = toHex(await sha256(text));
  if (!deps.voice) {
    const path = `voice/${hash}.txt`;
    return { url: await deps.store.put(path, new TextEncoder().encode(text), "text/plain; charset=utf-8"), path, text };
  }
  const path = `voice/${hash}.mp3`;
  if (await deps.store.has(path)) return { url: await deps.store.url(path), path, text };
  return { url: await deps.store.put(path, await deps.voice.speak(text), "audio/mpeg"), path, text };
}
