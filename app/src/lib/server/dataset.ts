// The SFLC.in shutdown dataset (data/sflc/, built by `bun run sflc build`): risk per district,
// rows for the heatmap and evidence lookups. Data: SFLC.in, CC BY-NC-SA 4.0.
import "server-only";
import { readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import type { ShutdownRow } from "@siope/core/model/dataset";
import { districtByCode } from "@siope/core/model/districts";
import { premiumBpsFor, type DistrictRisk } from "@siope/core/model/risk";
import shutdowns from "../../../../data/sflc/shutdowns.json";
import risk from "../../../../data/sflc/risk.json";

export const SFLC_CREDIT = shutdowns.credit;
const ROWS = shutdowns.records as ShutdownRow[];
const RISK = risk.districts as DistrictRisk[];
export const RISK_AS_OF = risk.asOf;
export const DATASET_SIZE = ROWS.length;

/** Shutdown-days per year by LGD district: the input of every premium quote. */
export const RISK_DAYS: Readonly<Record<number, number>> = Object.fromEntries(RISK.map((r) => [r.lgd, r.daysPerYear]));

export type HeatRow = { lgd: number; name: string; state: string; shutdowns: number; daysPerYear: number; lastStart: number; premiumBps: number };

/** Districts with a shutdown in the last five years, riskiest first. */
export const HEAT_ROWS: readonly HeatRow[] = RISK.flatMap((r) => {
  const d = districtByCode(r.lgd);
  return d ? [{ lgd: r.lgd, name: d.name, state: d.state, shutdowns: r.shutdowns, daysPerYear: r.daysPerYear, lastStart: r.lastStart, premiumBps: premiumBpsFor(r.daysPerYear) }] : [];
});

const byId = new Map(ROWS.map((r) => [r.trackerId, r]));
const byPageHash = new Map(ROWS.map((r) => [r.pageSha256, r.trackerId]));

export function shutdownRow(trackerId: string): ShutdownRow | undefined {
  return byId.get(trackerId);
}

/** The tracker record whose cached Firecrawl markdown hashes to `hex` (live-attested events). */
export function trackerForPageHash(hex: string): string | undefined {
  return byPageHash.get(hex);
}

const DATA = join(process.cwd(), "..", "data", "sflc");
let snapshot: Promise<Record<string, string>> | null = null;

/** The exact Firecrawl markdown of a record: the raw cache if present, else the committed raw.json.gz. */
export async function rawPage(trackerId: string): Promise<string | null> {
  if (!/^\d+$/.test(trackerId)) return null;
  const file = await readFile(join(DATA, "raw", `${trackerId}.md`), "utf8").catch(() => null);
  if (file !== null) return file;
  snapshot ??= readFile(join(DATA, "raw.json.gz")).then((b) => JSON.parse(gunzipSync(b).toString("utf8")), () => ({}));
  return (await snapshot)[trackerId] ?? null;
}
