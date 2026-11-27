// SFLC.in tracker dataset, through Firecrawl. Each step is resumable and skips what is cached.
//   bun run sflc crawl        map the site once (urls.json), batch scrape missing record pages as markdown
//   bun run sflc orders 45    download + hash up to 45 order PDFs; Firecrawl reads the first 2 pages (~6 credits each)
//   bun run sflc build        parse the cache into data/sflc/shutdowns.json (no network)
//   bun run sflc unpack       restore the raw cache from the committed raw.json.gz (fresh clone, no credits)
import { DirCache } from "@siope/adapters/store";
import { FirecrawlCrawler, FirecrawlDocuments, firecrawlFromEnv } from "@siope/adapters/firecrawl";
import { syncPages } from "@siope/core/flows/sync";
import { readOrders } from "@siope/core/flows/orders";
import { buildDataset } from "@siope/adapters/dataset";
import { FIXTURE_SLUGS } from "@siope/adapters/tracker";
import type { ShutdownRow } from "@siope/core/model/dataset";

const DATA = new URL("../data/sflc/", import.meta.url).pathname;
const log = { info: (m: string, d?: Record<string, unknown>) => console.log(new Date().toISOString(), m, d ? JSON.stringify(d) : "") };
const pages = new DirCache(`${DATA}raw`);
const [step = "build", arg] = process.argv.slice(2);

async function credits<T>(run: (fc: ReturnType<typeof firecrawlFromEnv>) => Promise<T>): Promise<T> {
  const fc = firecrawlFromEnv();
  const before = (await fc.getCreditUsage()).remainingCredits;
  try {
    return await run(fc);
  } finally {
    const after = (await fc.getCreditUsage()).remainingCredits;
    log.info("Firecrawl credits", { before, after, used: before - after });
  }
}

if (step === "crawl") {
  await credits(async (fc) => {
    const crawler = new FirecrawlCrawler(fc);
    const listFile = Bun.file(`${DATA}urls.json`);
    const urls: string[] = (await listFile.exists()) ? await listFile.json() : await crawler.recordUrls();
    if (!(await listFile.exists())) await Bun.write(listFile, `${JSON.stringify(urls.sort(), null, 1)}\n`);
    await syncPages({ crawler, cache: pages, log }, urls);
  });
} else if (step === "orders") {
  await credits(async (fc) => {
    const rows: ShutdownRow[] = (await Bun.file(`${DATA}shutdowns.json`).json()).records;
    // Demo districts first: every record touching a district of the five saved replay records.
    const lgds = (r: ShutdownRow) => r.districts.flatMap((d) => (d.lgd ? [d.lgd] : []));
    const demo = new Set(rows.filter((r) => r.trackerId in FIXTURE_SLUGS).flatMap(lgds));
    const ranked = rows.map((r) => ({ ...r, demo: lgds(r).some((l) => demo.has(l)) }));
    await readOrders({ reader: new FirecrawlDocuments(fc), cache: new DirCache(`${DATA}orders`, ".json"), log, download }, ranked, Number(arg ?? 45));
  });
} else if (step === "unpack") {
  const raw: Record<string, string> = JSON.parse(new TextDecoder().decode(Bun.gunzipSync(await Bun.file(`${DATA}raw.json.gz`).bytes())));
  for (const [id, md] of Object.entries(raw)) await pages.put(id, md);
  log.info("raw cache restored", { pages: Object.keys(raw).length });
} else if (step === "build") {
  await buildDataset(DATA, pages, log);
} else {
  throw new Error(`unknown step ${step}: crawl | orders <cap> | build | unpack`);
}

/** Order PDFs are on the tracker's own server; one at a time, with a gap, to stay polite. */
async function download(url: string): Promise<Uint8Array> {
  await Bun.sleep(500);
  const res = await fetch(url, { headers: { "user-agent": "siope-dataset/1.0 (research prototype)" } });
  if (!res.ok) throw new Error(`order PDF ${res.status}: ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}
