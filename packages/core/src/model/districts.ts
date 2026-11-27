// Every LGD district code (LGD dump of 27 Nov 2026; regenerate with scripts/lgd.ts).
import rows from "./districts.json";

export type District = { lgd: number; name: string; stateLgd: number; state: string };

export const DISTRICTS: readonly District[] = rows.map((r) => ({
  lgd: Number(r.lgd),
  name: r.name,
  stateLgd: Number(r.stateLgd),
  state: r.state,
}));

const byCode = new Map(DISTRICTS.map((d) => [d.lgd, d]));
const key = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
const byName = new Map(DISTRICTS.map((d) => [`${key(d.state)}|${key(d.name)}`, d]));

export function districtByCode(lgd: number): District | undefined {
  return byCode.get(lgd);
}

/** Matches a tracker's district name within its state; tolerant of case, spaces and punctuation. */
export function districtByName(state: string, name: string): District | undefined {
  return byName.get(`${key(state)}|${key(name)}`);
}
