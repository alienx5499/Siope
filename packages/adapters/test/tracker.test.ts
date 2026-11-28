import { expect, test } from "bun:test";
import { recordFromExtraction } from "@siope/core/model/extraction";
import { FixtureTracker, trackerUrl } from "../src/tracker";
import { TtlCache } from "../src/solana/cache";

test("Firecrawl JSON extraction becomes a record", () => {
  const r = recordFromExtraction("1509", trackerUrl("1509"), { state: "Bihar", district: "Muzaffarpur", start: "24 Jul 2026 12:00", end: "26 Jul 2026 10:00" });
  expect(r.districts).toEqual(["Muzaffarpur"]);
  expect((r.end - r.start) / 3600).toBe(46);
});

test("incomplete extraction is refused", () => {
  expect(() => recordFromExtraction("1", "u", { state: "Bihar", district: "", start: "24 Jul 2026 12:00", end: "26 Jul 2026 10:00" })).toThrow();
  expect(() => recordFromExtraction("1", "u", { state: "Bihar", district: "X", start: "26 Jul 2026 12:00", end: "24 Jul 2026 10:00" })).toThrow();
});

test("fixture tracker reads saved snapshots", async () => {
  const snapshots = (await import("../../../fixtures/sflc/snapshots.json")).default as Record<string, string>;
  const r = await new FixtureTracker(snapshots).read("1515");
  expect(r.via).toBe("fixture");
  expect(r.record.districts).toEqual(["Siang", "Upper Siang"]);
});

test("ttl cache serves one load per key until it expires", async () => {
  let loads = 0;
  const c = new TtlCache<number>(1000);
  const load = async () => ++loads;
  await c.get("a", load);
  await c.get("a", load);
  expect(loads).toBe(1);
  c.clear();
  await c.get("a", load);
  expect(loads).toBe(2);
});

test("ttl cache stays bounded when many wallets are looked up", async () => {
  const c = new TtlCache<number>(60_000, 3);
  for (const k of ["w1", "w2", "w3", "w4", "w5"]) await c.get(k, async () => 1);
  let reloaded = 0;
  await c.get("w1", async () => ++reloaded);
  expect(reloaded).toBe(1); // the oldest key was dropped to make room
  await c.get("w5", async () => ++reloaded);
  expect(reloaded).toBe(1); // a recent key is still served from the cache
});

import { confirmedStatus } from "../src/solana/confirm";

test("a signature counts as confirmed at confirmed or finalized, and a failed one throws", () => {
  expect(confirmedStatus("s", null)).toBeUndefined();
  expect(confirmedStatus("s", { err: null, confirmationStatus: "processed" })).toBeUndefined();
  expect(confirmedStatus("s", { err: null, confirmationStatus: "confirmed" })).toBe(true);
  expect(confirmedStatus("s", { err: null, confirmationStatus: "finalized" })).toBe(true);
  expect(() => confirmedStatus("s", { err: { InstructionError: [1, { Custom: 6000n }] } })).toThrow('transaction s failed: {"InstructionError":[1,{"Custom":"6000"}]}');
});
