// "Simulate shutdown": replays a real past tracker record through the same attest + claim path (labelled REPLAY).
import { attestRecord } from "@siope/core/flows/attest";
import { payEvent } from "@siope/core/flows/payout";
import { FIXTURE_SLUGS } from "@siope/adapters/tracker";
import { deps } from "@/lib/server/deps";
import { cardFor, cardState, findPolicy } from "@/lib/server/views";
import { snapshotCard } from "@/lib/server/cards";
import { paidFor } from "@/lib/server/receipts";
import { archiveEvidence } from "@/lib/server/evidence";

/** Stores the paid card as the chain now has it: every receipt, so a second payout shows the total. */
async function snapshotPaid(policy: string) {
  const found = await findPolicy(policy);
  const paid = found && (await paidFor(found.policy, found.pool));
  if (found && paid) await snapshotCard(await cardFor(found.policy, paid), cardState(found.policy).version);
}

export const maxDuration = 60;
const lastRun = new Map<string, number>();
const log = { info: (m: string, d?: Record<string, unknown>) => console.info(m, d ?? "") };

export async function POST(req: Request) {
  const { trackerId } = (await req.json()) as { trackerId?: string };
  if (!trackerId || !FIXTURE_SLUGS[trackerId]) return Response.json({ error: "pick one of the saved tracker records" }, { status: 400 });
  // Attestor transactions cost devnet SOL: one replay per client every 20 seconds.
  const who = req.headers.get("x-forwarded-for") ?? "local";
  if (Date.now() - (lastRun.get(who) ?? 0) < 20_000) return Response.json({ error: "one replay every 20 seconds" }, { status: 429 });
  lastRun.set(who, Date.now());

  const d = deps();
  const writer = await d.writer("demo");
  const chainNow = Math.floor(Date.now() / 1000);
  const events = await attestRecord({ tracker: d.tracker, writer, log, archive: archiveEvidence }, { trackerId, replay: true, now: chainNow });
  const pool = await d.readers.demo.poolState();
  const payouts = [];
  for (const e of events) {
    const paid = await payEvent(
      { reader: d.readers.demo, writer, voice: d.voice, store: d.store, maxDaysPerEvent: pool.terms.maxDaysPerEvent, log },
      { event: e.event, districtCode: e.districtCode, district: e.district, startTs: e.report.startTs, endTs: e.report.endTs },
    );
    payouts.push(...paid.map(({ voicePath: _p, voiceText: _t, ...p }) => ({ ...p, amount: p.amount.toString() })));
    // The new event and claims must be visible to the card and to the next tool read.
    d.readers.demo.invalidate();
    await Promise.all(paid.map((p) => snapshotPaid(p.policy)));
    // The payout is already on chain: an index write that fails is logged, not turned into a failed response.
    await Promise.all(paid.map((p) => d.records?.recordPayout({ ...p, event: e.event, replay: true }).catch((err: Error) => console.error("claim index write failed", err.message))));
  }
  return Response.json({
    replay: true,
    via: process.env.FIRECRAWL_API_KEY ? "firecrawl" : "fixture",
    events: events.map((e) => ({ district: e.district, event: e.event, startTs: e.report.startTs, endTs: e.report.endTs, signatures: e.signatures })),
    payouts,
  });
}
