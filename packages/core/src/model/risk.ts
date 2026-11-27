// Risk-based pricing. A district's risk is how many days a year it lost to shutdowns over the last
// five years; the premium is that chance of losing a covered day, loaded and kept between a floor and cap.
import { DAY, type PoolTerms } from "./cover";
import { span, type ShutdownRow } from "./dataset";

export const PRICING = {
  years: 5,
  /** Margin over the expected loss: pays for attestors and keeps the pool solvent in bad years. */
  loading: 1.5,
  /** Equal to the pools' default premium_bps, so a district the chain has no rate for pays the floor too. */
  floorBps: 200,
  capBps: 2_000,
} as const;
const YEAR = 365 * DAY;

export type DistrictRisk = { lgd: number; shutdowns: number; shutdownDays: number; daysPerYear: number; lastStart: number };

/**
 * premium_bps = clamp(round(10,000 x loading x daysPerYear / 365), floor, cap)
 * Premium = cover x premium_bps / 10,000, the same rule the program applies.
 */
export function premiumBpsFor(daysPerYear: number): number {
  const bps = Math.round((10_000 * PRICING.loading * daysPerYear) / 365);
  return Math.min(PRICING.capBps, Math.max(PRICING.floorBps, bps));
}

/** Started days covered by a set of windows, overlapping windows counted once. */
export function unionDays(windows: { from: number; to: number }[]): number {
  const sorted = [...windows].sort((a, b) => a.from - b.from);
  let days = 0;
  let cur: { from: number; to: number } | null = null;
  for (const w of sorted) {
    if (cur && w.from <= cur.to) cur.to = Math.max(cur.to, w.to);
    else {
      if (cur) days += Math.ceil((cur.to - cur.from) / DAY);
      cur = { ...w };
    }
  }
  return cur ? days + Math.ceil((cur.to - cur.from) / DAY) : days;
}

/** Per LGD district: shutdowns and shutdown-days in the `years` before `asOf`, clipped to that range. */
export function districtRisk(rows: readonly ShutdownRow[], asOf: number, years: number = PRICING.years): Map<number, DistrictRisk> {
  const since = asOf - years * YEAR;
  const windows = new Map<number, { from: number; to: number }[]>();
  const last = new Map<number, number>();
  for (const r of rows) {
    const s = span(r);
    if (!s || s.to <= since || s.from >= asOf) continue;
    const clipped = { from: Math.max(s.from, since), to: Math.min(s.to, asOf) };
    for (const d of new Set(r.districts.flatMap((x) => (x.lgd === null ? [] : [x.lgd])))) {
      const list = windows.get(d) ?? [];
      list.push(clipped);
      windows.set(d, list);
      last.set(d, Math.max(last.get(d) ?? 0, s.from));
    }
  }
  const out = new Map<number, DistrictRisk>();
  for (const [lgd, w] of windows) {
    const shutdownDays = unionDays(w);
    out.set(lgd, { lgd, shutdowns: w.length, shutdownDays, daysPerYear: shutdownDays / years, lastStart: last.get(lgd)! });
  }
  return out;
}

/** Premium for a district from a days-per-year table; a district with no recorded shutdown pays the floor. */
export function districtPremiumBps(daysPerYear: Readonly<Record<number, number>>, lgd: number): number {
  return premiumBpsFor(daysPerYear[lgd] ?? 0);
}

/** Pool terms priced for one district: what the cover page, the voice agent and the program all charge. */
export function districtTerms(terms: PoolTerms, daysPerYear: Readonly<Record<number, number>>, lgd: number): PoolTerms {
  return { ...terms, premiumBps: districtPremiumBps(daysPerYear, lgd) };
}
