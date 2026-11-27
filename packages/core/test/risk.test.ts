import { describe, expect, test } from "bun:test";
import { DAY } from "../src/model/cover";
import type { ShutdownRow } from "../src/model/dataset";
import { districtPremiumBps, districtRisk, premiumBpsFor, PRICING, unionDays } from "../src/model/risk";

const ASOF = 1_800_000_000;
const row = (id: string, lgds: number[], from: number, hours: number): ShutdownRow => ({
  trackerId: id,
  url: `https://internetshutdowns.in/india-shutdowns/${id}/x-2026/`,
  state: "Bihar",
  stateLgd: 10,
  districts: lgds.map((lgd) => ({ name: String(lgd), lgd })),
  start: from,
  end: from + hours * 3600,
  nature: "",
  network: "",
  status: "Ended",
  published: "",
  durationHours: hours,
  orderPdf: null,
  pageSha256: "",
});

describe("district risk and premium", () => {
  test("premium follows days lost per year, between floor and cap", () => {
    expect(premiumBpsFor(0)).toBe(PRICING.floorBps);
    expect(premiumBpsFor(10)).toBe(411); // 10,000 x 1.5 x 10 / 365
    expect(premiumBpsFor(365)).toBe(PRICING.capBps);
    expect(districtPremiumBps({ 208: 10 }, 208)).toBe(411);
    expect(districtPremiumBps({ 208: 10 }, 35)).toBe(PRICING.floorBps);
  });

  test("overlapping windows count once; a started day counts", () => {
    expect(unionDays([{ from: 0, to: 46 * 3600 }, { from: DAY, to: 2 * DAY }])).toBe(2);
    expect(unionDays([{ from: 0, to: 1 }, { from: 10 * DAY, to: 10 * DAY + 1 }])).toBe(2);
    expect(unionDays([])).toBe(0);
  });

  test("only the last five years count, per district", () => {
    const old = ASOF - 6 * 365 * DAY;
    const risk = districtRisk([row("1", [208, 35], ASOF - 10 * DAY, 46), row("2", [208], ASOF - 5 * DAY, 10), row("3", [208], old, 500)], ASOF);
    expect(risk.get(208)).toEqual({ lgd: 208, shutdowns: 2, shutdownDays: 3, daysPerYear: 0.6, lastStart: ASOF - 5 * DAY });
    expect(risk.get(35)?.shutdownDays).toBe(2);
  });
});
