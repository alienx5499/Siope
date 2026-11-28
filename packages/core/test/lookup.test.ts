import { describe, expect, test } from "bun:test";
import { eventsAcrossPools, policiesAcrossPools } from "../src/flows/lookup";
import { MAX_TOOL_ROWS, districtEvents, policyStatus } from "../src/flows/assistant";
import type { CoverReader, EventView, PolicyView } from "../src/flows/interfaces";
import { cardStatus, cardVersion } from "../src/model/card/status";

const DAY = 86_400;
const NOW = 1_795_000_000;

const policy = (over: Partial<PolicyView>): PolicyView => ({
  address: "p", pool: "pool", holder: "W", serial: 1, districtCode: 208, stateCode: 10, dailyCover: 500_000_000n,
  days: 7, paidDays: 0, startTs: NOW - DAY, endTs: NOW + 6 * DAY, status: "active", ...over,
});
const event = (over: Partial<EventView>): EventView => ({
  address: "e", districtCode: 208, startTs: NOW - DAY, endTs: NOW, evidenceHash: "00", replay: false, confirmed: true, attestations: 3, ...over,
});

function reader(policies: PolicyView[], events: EventView[]): CoverReader & { calls: string[] } {
  const calls: string[] = [];
  return {
    calls,
    policiesInDistrict: async () => [],
    policiesOf: async (h) => (calls.push(`of:${h}`), policies.filter((p) => p.holder === h)),
    events: async () => (calls.push("events"), events),
    hasReceipt: async () => false,
  };
}

const deps = (main: CoverReader, demo: CoverReader) => ({
  pools: { main, demo },
  tx: { buyPolicy: async () => ({ transaction: "", policy: "" }) },
  terms: { premiumBps: 200, maxExposureBps: 8000, maxDaysPerEvent: 3, waitingSecs: 0, claimGraceSecs: 0, demo: true },
  riskDaysPerYear: {},
  now: () => NOW,
});

describe("lookups across pools", () => {
  test("a holder's policies come from the main and the demo pool, newest first, each tagged with its pool", async () => {
    const main = reader([policy({ address: "m1", startTs: NOW - 9 * DAY })], []);
    const demo = reader([policy({ address: "d1" }), policy({ address: "other", holder: "X" })], []);
    const rows = await policiesAcrossPools({ main, demo }, "W");
    expect(rows.map((r) => [r.address, r.poolName])).toEqual([["d1", "demo"], ["m1", "main"]]);
    expect(main.calls).toEqual(["of:W"]);
    expect(demo.calls).toEqual(["of:W"]);
  });

  test("events of both pools, newest first", async () => {
    const rows = await eventsAcrossPools({
      main: reader([], [event({ address: "live", startTs: NOW - 30 * DAY })]),
      demo: reader([], [event({ address: "replay", replay: true })]),
    });
    expect(rows.map((r) => [r.address, r.poolName, r.replay])).toEqual([["replay", "demo", true], ["live", "main", false]]);
  });
});

describe("assistant tools read both pools", () => {
  test("policy_status finds the main pool policy that the demo-only read missed, and says it was paid", async () => {
    const main = reader([policy({ address: "m1", paidDays: 3 })], []);
    const out = await policyStatus(deps(main, reader([], [])), "W");
    expect(out.total).toBe(1);
    expect(out.policies[0]).toMatchObject({ policy: "m1", pool: "main pool", status: "paid", paidDays: 3 });
    expect(out.policies[0].text).toContain("main pool: paid");
  });

  test("district_events labels replays REPLAY in the text the agent reads", async () => {
    const out = await districtEvents(
      deps(reader([], [event({ address: "live", startTs: NOW - 9 * DAY })]), reader([], [event({ address: "rp", replay: true }), event({ address: "elsewhere", districtCode: 35 })])),
      208,
    );
    expect(out.events.map((e) => [e.event, e.kind])).toEqual([["rp", "REPLAY"], ["live", "LIVE"]]);
    expect(out.events[0].text).toStartWith("REPLAY, a past order run again in the demo pool");
    expect(out.events[1].text).not.toContain("REPLAY");
  });

  test("responses stay bounded and say how many were left out", async () => {
    const many = Array.from({ length: 30 }, (_, i) => event({ address: `e${i}`, startTs: NOW - i * DAY }));
    const out = await districtEvents(deps(reader([], many), reader([], many)), 208);
    expect(out.events).toHaveLength(MAX_TOOL_ROWS);
    expect(out).toMatchObject({ shown: MAX_TOOL_ROWS, total: 60 });
  });
});

describe("card status and version", () => {
  test("paid wins, then expired (on chain or past the window), else active", () => {
    expect(cardStatus(policy({ paidDays: 1, status: "expired" }), NOW)).toBe("paid");
    expect(cardStatus(policy({ status: "expired" }), NOW)).toBe("expired");
    expect(cardStatus(policy({ endTs: NOW - 1 }), NOW)).toBe("expired");
    expect(cardStatus(policy({}), NOW)).toBe("active");
  });

  test("the version changes on every payout and on expiry, so a versioned URL never needs a refresh", () => {
    const p = policy({});
    expect(cardVersion(p, NOW)).toBe("active");
    expect(cardVersion(p, p.endTs + 1)).toBe("expired");
    expect(cardVersion(policy({ paidDays: 3 }), NOW)).toBe("paid-3");
    expect(cardVersion(policy({ paidDays: 4 }), NOW)).toBe("paid-4");
  });
});
