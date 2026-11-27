// Cached tracker markdown to data/sflc/shutdowns.json, risk.json and unmatched.json. No network.
import { readFile, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import type { Log, TextCache } from "@siope/core/flows/interfaces";
import { normalise, type ShutdownRow } from "@siope/core/model/dataset";
import { sha256, toHex } from "@siope/core/model/evidence";
import type { OrderRecord } from "@siope/core/model/order";
import { districtRisk, PRICING } from "@siope/core/model/risk";
import { parseTrackerMarkdown, recordId } from "@siope/core/model/sflc";
import { DirCache } from "./store";

export const CREDIT = "Data: SFLC.in Internet Shutdowns Tracker (internetshutdowns.in), CC BY-NC-SA 4.0";

const readUrls = async (dir: string): Promise<string[]> => JSON.parse(await readFile(`${dir}urls.json`, "utf8"));

/** Adds record URLs found later (by the watcher) to data/sflc/urls.json. */
export async function addUrls(dir: string, urls: string[]): Promise<void> {
  const known = await readUrls(dir).catch(() => [] as string[]);
  const all = [...new Set([...known, ...urls])].sort();
  if (all.length > known.length) await writeFile(`${dir}urls.json`, `${JSON.stringify(all, null, 1)}\n`);
}

export async function buildDataset(dir: string, pages: TextCache, log: Log): Promise<void> {
  const urls = await readUrls(dir);
  const urlOf = new Map(urls.map((u) => [recordId(u), u]));
  const orders = new DirCache(`${dir}orders`, ".json");
  const unmatched = new Map<string, number>();
  const note = (state: string, name: string) => unmatched.set(`${state} | ${name}`, (unmatched.get(`${state} | ${name}`) ?? 0) + 1);

  const rows: ShutdownRow[] = [];
  const raw: Record<string, string> = {};
  for (const id of (await pages.keys()).sort()) {
    const md = (await pages.get(id))!;
    raw[id] = md;
    const url = urlOf.get(id);
    if (!url) continue;
    try {
      const row = normalise(parseTrackerMarkdown(md, url), toHex(await sha256(md)), note);
      const order = await orders.get(id);
      rows.push(order ? { ...row, order: JSON.parse(order) as OrderRecord } : row);
    } catch (e) {
      log.info("page not parsed", { id, reason: (e as Error).message });
    }
  }
  rows.sort((a, b) => (b.start ?? 0) - (a.start ?? 0) || Number(b.trackerId) - Number(a.trackerId));

  const asOf = Math.floor(Date.now() / 86_400_000) * 86_400;
  const risk = [...districtRisk(rows, asOf).values()].sort((a, b) => b.daysPerYear - a.daysPerYear);
  // The raw markdown, compressed and committed: anyone can re-hash a page without re-scraping it.
  await writeFile(`${dir}raw.json.gz`, gzipSync(JSON.stringify(raw), { level: 9 }));
  await writeFile(`${dir}shutdowns.json`, `${JSON.stringify({ credit: CREDIT, generatedAt: asOf, records: rows })}\n`);
  await writeFile(`${dir}risk.json`, `${JSON.stringify({ credit: CREDIT, asOf, pricing: PRICING, districts: risk })}\n`);
  const misses = [...unmatched].sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ district: k, records: n }));
  await writeFile(`${dir}unmatched.json`, `${JSON.stringify(misses, null, 1)}\n`);

  const withWindow = rows.filter((r) => r.start !== null && r.end !== null).length;
  const names = rows.flatMap((r) => r.districts);
  log.info("dataset built", {
    records: rows.length,
    withWindow,
    withOrderPdf: rows.filter((r) => r.orderPdf).length,
    ordersRead: rows.filter((r) => r.order).length,
    districtNames: names.length,
    matched: names.filter((d) => d.lgd !== null).length,
    unmatchedNames: misses.length,
    riskDistricts: risk.length,
  });
}
