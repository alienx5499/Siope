import { describe, expect, test } from "bun:test";
import { hindiNumber, hindiTusdc } from "../src/model/hindi";
import { daysToPay, fieldValue, overlapDays, premium, quote, DAY } from "../src/model/cover";
import { districtByCode, districtByName } from "../src/model/districts";
import { formatTusdc } from "../src/model/money";
import { htmlToSnapshot, parseIst, parseSnapshot } from "../src/model/tracker";
import { replayWindow } from "../src/model/replay";

const fixture = (id: string) => Bun.file(new URL(`../../../fixtures/sflc/${id}.html`, import.meta.url)).text();

describe("cover math matches the program", () => {
  test("premium is bps of total cover", () => expect(premium(500_000_000n, 30, 200)).toBe(300_000_000n));
  test("46 h shutdown is two lost days", () => expect(overlapDays(0, 46 * 3600, 0, 30 * DAY)).toBe(2));
  test("no overlap is zero", () => expect(overlapDays(0, DAY, DAY, 2 * DAY)).toBe(0));
  test("pay capped per event and by days left", () => {
    expect(daysToPay(10, 3, 30, 0)).toBe(3);
    expect(daysToPay(2, 3, 30, 29)).toBe(1);
  });
  test("quote opens after the waiting period", () => {
    const q = quote({ premiumBps: 200, maxExposureBps: 8000, maxDaysPerEvent: 3, waitingSecs: 3 * DAY, claimGraceSecs: 0, demo: false }, 50_000_000n, 30, 1000);
    expect(q.startsAt).toBe(1000 + 3 * DAY);
    expect(q.maxPayout).toBe(1_500_000_000n);
  });
});

describe("tracker records", () => {
  test("IST times convert to unix", () => expect(parseIst("24 Jul 2026 12:00")).toBe(Date.UTC(2026, 6, 24, 6, 30) / 1000));

  test("Muzaffarpur, Jul 2026", async () => {
    const r = parseSnapshot(htmlToSnapshot(await fixture("1509")), "1509", "https://internetshutdowns.in/india-shutdowns/1509/bihar-2026/");
    expect(r.state).toBe("Bihar");
    expect(r.districts).toEqual(["Muzaffarpur"]);
    expect((r.end - r.start) / 3600).toBe(46);
    expect(r.orderRef).not.toBeNull();
  });

  test("multi-district record (Kokrajhar, Chirang)", async () => {
    const r = parseSnapshot(htmlToSnapshot(await fixture("1499")), "1499", "u");
    expect(r.districts).toEqual(["Chirang", "Kokrajhar"]);
    expect(r.districts.map((d) => districtByName(r.state, d)?.lgd)).toEqual([612, 294]);
  });

  test("page without a window is refused", () => expect(() => parseSnapshot("State\nBihar", "x", "u")).toThrow());

  test("replay keeps duration and starts now", async () => {
    const r = parseSnapshot(htmlToSnapshot(await fixture("1511")), "1511", "u");
    const w = replayWindow(r, 1_000);
    expect(w.end - w.start).toBe(r.end - r.start);
    expect(w.start).toBeGreaterThan(1_000);
  });
});

describe("districts and money", () => {
  test("LGD lookups", () => {
    expect(districtByCode(208)?.name).toBe("Muzaffarpur");
    expect(districtByName("Punjab", "kapurthala")?.lgd).toBe(35);
  });
  test("tUSDC formatting", () => {
    expect(formatTusdc(1_500_000_000n)).toBe("1,500");
    expect(formatTusdc(1_250_000n)).toBe("1.25");
  });
});

import { parseSiws, siwsAcceptable, siwsMessage } from "../src/model/siws";

describe("sign in with solana message", () => {
  const f = { domain: "siope.app", address: "9hFPexgXKBoJJJkjHrsaveg15VnyRTThoNyLTSGGJGoY", nonce: "abc123", issuedAt: "2026-11-28T00:00:00.000Z" };
  test("round trips", () => expect(parseSiws(siwsMessage(f))).toEqual(f));
  test("rejects other domains, wrong nonce, stale messages", () => {
    const now = Date.parse(f.issuedAt) + 1000;
    expect(siwsAcceptable(f, { domain: "siope.app", nonce: "abc123", now })).toBe(true);
    expect(siwsAcceptable(f, { domain: "evil.app", nonce: "abc123", now })).toBe(false);
    expect(siwsAcceptable(f, { domain: "siope.app", nonce: "zzz", now })).toBe(false);
    expect(siwsAcceptable(f, { domain: "siope.app", nonce: "abc123", now: now + 3_600_000 })).toBe(false);
  });
  test("garbage is null", () => expect(parseSiws("hello")).toBeNull());
});

describe("cover form fields", () => {
  test("a cleared field stays empty so the user can retype (no stray 1 in front)", () => {
    expect(fieldValue("")).toBe(0);
    expect(fieldValue("7", 365)).toBe(7);
    expect(fieldValue("500")).toBe(500);
    expect(fieldValue("900", 365)).toBe(365);
    expect(fieldValue("0", 365)).toBe(1);
    expect(fieldValue("2.7", 365)).toBe(2);
  });
});

describe("hindi numbers for the voice note", () => {
  test("amounts are spoken as people say them", () => {
    expect(hindiNumber(0)).toBe("शून्य");
    expect(hindiNumber(99)).toBe("निन्यानबे");
    expect(hindiNumber(70)).toBe("सत्तर");
    expect(hindiNumber(500)).toBe("पाँच सौ");
    expect(hindiNumber(1500)).toBe("पंद्रह सौ");
    expect(hindiNumber(3500)).toBe("पैंतीस सौ");
    expect(hindiNumber(10_000)).toBe("दस हज़ार");
    expect(hindiNumber(1250)).toBe("एक हज़ार दो सौ पचास");
    expect(hindiNumber(2_000_000)).toBe("बीस लाख");
    expect(hindiNumber(1_23_45_678)).toBe("एक करोड़ तेईस लाख पैंतालीस हज़ार छह सौ अठहत्तर");
    expect(hindiTusdc(1_500_000_000n)).toBe("पंद्रह सौ");
    expect(hindiTusdc(1_500_500_000n)).toBe("1,500.5");
    expect(() => hindiNumber(-1)).toThrow();
  });
});
