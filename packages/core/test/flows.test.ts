import { describe, expect, test } from "bun:test";
import { attestRecord } from "../src/flows/attest";
import { payEvent, payable, voiceNote } from "../src/flows/payout";
import { buildBuyTx, quoteCover } from "../src/flows/assistant";
import type { CoverReader, CoverWriter, EventReport, PolicyView } from "../src/flows/interfaces";
import { parseSnapshot } from "../src/model/tracker";

const DAY = 86_400;
const log = { info: () => {} };
const snapshot = "State\nBihar\nDistrict(s)\nMuzaffarpur, Atlantis\nShutdown Window\n24 Jul 2026 12:00\n-\n26 Jul 2026 10:00\nOrder PDF";
const tracker = { read: async (id: string) => ({ record: parseSnapshot(snapshot, id, "https://x/1509"), snapshot, via: "fixture" as const }) };

function fakeWriter() {
  const attests: [number, EventReport][] = [];
  const claims: string[] = [];
  const writer: CoverWriter = {
    attest: async (i, r) => (attests.push([i, r]), { event: `ev-${r.districtCode}`, signature: `sig-${i}` }),
    claim: async (p) => (claims.push(p.address), `claim-${p.address}`),
  };
  return { writer, attests, claims };
}

const policy = (over: Partial<PolicyView>): PolicyView => ({
  address: "p1", pool: "pool1", holder: "h1", serial: 1, districtCode: 208, stateCode: 10, dailyCover: 50_000_000n,
  days: 30, paidDays: 0, startTs: 0, endTs: 30 * DAY, status: "active", ...over,
});

describe("attest", () => {
  test("both attestors sign the same report per known district; unknown districts skipped", async () => {
    const { writer, attests } = fakeWriter();
    const out = await attestRecord({ tracker, writer, log }, { trackerId: "1509", replay: false, now: 0 });
    expect(out.map((e) => e.districtCode)).toEqual([208]);
    expect(attests.map(([i]) => i)).toEqual([0, 1]);
    expect(attests[0][1]).toBe(attests[1][1]);
    expect(attests[0][1].endTs - attests[0][1].startTs).toBe(46 * 3600);
  });

  test("archives the exact snapshot under its hash before any attestor signs", async () => {
    const { writer, attests } = fakeWriter();
    const kept: { sha256: string; text: string; signedBefore: number }[] = [];
    const archive = async (d: { sha256: string; text: string }) => void kept.push({ ...d, signedBefore: attests.length });
    await attestRecord({ tracker, writer, log, archive }, { trackerId: "1509", replay: true, now: 0 });
    expect(kept).toHaveLength(1);
    expect(kept[0].text).toBe(snapshot);
    expect(kept[0].signedBefore).toBe(0);
    expect(Buffer.from(attests[0][1].evidenceHash).toString("hex")).toBe(kept[0].sha256);
  });

  test("replay shifts the window to now and flags it", async () => {
    const { writer, attests } = fakeWriter();
    await attestRecord({ tracker, writer, log }, { trackerId: "1509", replay: true, now: 5_000_000_000 });
    expect(attests[0][1].replay).toBe(true);
    expect(attests[0][1].startTs).toBeGreaterThan(5_000_000_000);
  });
});

describe("payout", () => {
  const ev = { event: "ev-208", districtCode: 208, district: "Muzaffarpur", startTs: DAY, endTs: DAY + 46 * 3600 };

  test("amount follows the cover rules", () => {
    expect(payable(policy({}), ev, 3)).toBe(100_000_000n);
    expect(payable(policy({ status: "expired" }), ev, 3)).toBe(0n);
    expect(payable(policy({ startTs: 10 * DAY }), ev, 3)).toBe(0n);
  });

  test("pays due policies once, skips claimed ones, leaves a voice note", async () => {
    const { writer, claims } = fakeWriter();
    const reader: CoverReader = {
      policiesInDistrict: async () => [policy({ address: "a" }), policy({ address: "b" }), policy({ address: "c", startTs: 10 * DAY })],
      policiesOf: async () => [],
      events: async () => [],
      hasReceipt: async (p) => p === "b",
    };
    const spoken: string[] = [];
    const voice = { speak: async (t: string) => (spoken.push(t), new Uint8Array([1])) };
    const kept = new Set<string>();
    const store = { put: async (path: string) => (kept.add(path), `file://${path}`), has: async (path: string) => kept.has(path), url: async (path: string) => `file://${path}` };
    const out = await payEvent({ reader, writer, voice, store, maxDaysPerEvent: 3, log }, ev);
    expect(claims).toEqual(["a"]);
    expect(out[0].voiceUrl).toMatch(/^file:\/\/voice\/[0-9a-f]{64}\.mp3$/);
    expect(out[0].voicePath).toBe(out[0].voiceUrl.slice("file://".length));
    expect(spoken[0]).toContain("Muzaffarpur shutdown confirmed, 100 tUSDC paid");
    // Same words again: served from the store, not spoken (paid for) a second time.
    expect((await voiceNote({ voice, store }, "Muzaffarpur", 100_000_000n)).url).toBe(out[0].voiceUrl);
    expect(spoken).toHaveLength(1);
  });

  test("without a voice provider the Hindi script is saved as text", async () => {
    const { writer } = fakeWriter();
    const reader: CoverReader = { policiesInDistrict: async () => [policy({})], policiesOf: async () => [], events: async () => [], hasReceipt: async () => false };
    const saved: string[] = [];
    const store = { put: async (path: string, bytes: Uint8Array) => (saved.push(new TextDecoder().decode(bytes)), path), has: async () => false, url: async (p: string) => p };
    const out = await payEvent({ reader, writer, voice: null, store, maxDaysPerEvent: 3, log }, ev);
    expect(out[0].voiceUrl).toEndWith(".txt");
    expect(saved[0]).toContain("इंटरनेट बंद");
  });
});

describe("assistant tools", () => {
  const terms = { premiumBps: 200, maxExposureBps: 8000, maxDaysPerEvent: 3, waitingSecs: 0, claimGraceSecs: 0, demo: true };
  const reader = { policiesInDistrict: async () => [], policiesOf: async () => [], events: async () => [], hasReceipt: async () => false };
  let built: unknown;
  const tx = { buyPolicy: async (r: unknown) => ((built = r), { transaction: "AAAA", policy: "P" }) };
  const deps = { pools: { main: reader, demo: reader }, tx, terms, riskDaysPerYear: { 35: 10 }, now: () => 1_795_000_000 };

  test("quote by name, priced by the district's shutdown history", () => {
    // Kapurthala: 10 shutdown days a year = 411 bps of 140 cover
    expect(quoteCover(deps, { district: "Kapurthala, Punjab", days: 7, dailyCover: 20 }).premium).toBe("5.754 tUSDC");
    // Muzaffarpur has no history in this table: the floor, 2%
    expect(quoteCover(deps, { district: 208, days: 7, dailyCover: 20 }).premium).toBe("2.8 tUSDC");
  });
  test("unknown district is a clear error", () => expect(() => quoteCover(deps, { district: "Gotham", days: 1, dailyCover: 1 })).toThrow("Unknown district"));
  test("buy tx is unsigned and explained", async () => {
    const r = await buildBuyTx(deps, { wallet: "W", district: 208, days: 7, dailyCover: 20 });
    expect(built).toEqual({ holder: "W", districtCode: 208, stateCode: 10, days: 7, dailyCover: 20_000_000n });
    expect(r.summary).toContain("never signs");
    expect(r.summary).toContain("Muzaffarpur");
  });
});

import { mapLimit } from "../src/flows/concurrency";

describe("mapLimit", () => {
  test("keeps order, never exceeds the limit, handles empty input", async () => {
    let inFlight = 0;
    let peak = 0;
    const out = await mapLimit([5, 1, 4, 2, 3], 2, async (n) => {
      peak = Math.max(peak, ++inFlight);
      await Bun.sleep(n);
      inFlight--;
      return n * 10;
    });
    expect(out).toEqual([50, 10, 40, 20, 30]);
    expect(peak).toBe(2);
    expect(await mapLimit([], 3, async (x) => x)).toEqual([]);
  });
});

import { pollUntil } from "../src/flows/concurrency";

describe("pollUntil", () => {
  const plan = { firstMs: 250, maxMs: 1_000, timeoutMs: 60_000 };

  test("answers on the first hit, waiting 250 ms, then 1.5x longer up to 1 s", async () => {
    const waits: number[] = [];
    let calls = 0;
    const out = await pollUntil(async () => (++calls === 6 ? "ok" : undefined), plan, async (ms) => void waits.push(ms));
    expect(out).toBe("ok");
    expect(waits).toEqual([250, 375, 563, 845, 1000]);
  });

  test("gives up after the timeout and passes errors through", async () => {
    expect(await pollUntil(async () => undefined, { firstMs: 1, maxMs: 1, timeoutMs: 5 })).toBeUndefined();
    await expect(pollUntil(async () => Promise.reject(new Error("refused")), plan)).rejects.toThrow("refused");
  });
});
