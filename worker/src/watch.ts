// Tracker watcher. Off by default: nothing schedules it, you run it.
//   bun run watch               one pass: newest tracker entries, new records only, then rebuild the dataset
//   bun run watch --every 60    keep going, one pass every 60 minutes
// Each pass costs 1 Firecrawl credit for the listing page plus about 5 per new record (markdown + JSON).
// Records already cached are never fetched again, so a pass with nothing new changes nothing.
import { addUrls, buildDataset } from "@siope/adapters/dataset";
import { FirecrawlCrawler, firecrawlFromEnv } from "@siope/adapters/firecrawl";
import { DirCache } from "@siope/adapters/store";
import { watchLatest } from "@siope/core/flows/sync";

const DATA = new URL("../../data/sflc/", import.meta.url).pathname;
const log = { info: (m: string, d?: Record<string, unknown>) => console.log(new Date().toISOString(), m, d ? JSON.stringify(d) : "") };
const i = process.argv.indexOf("--every");
const everyMinutes = i > 0 ? Number(process.argv[i + 1]) : 0;
if (i > 0 && !(everyMinutes >= 5)) throw new Error("--every takes minutes, at least 5");

const deps = { crawler: new FirecrawlCrawler(firecrawlFromEnv()), cache: new DirCache(`${DATA}raw`), log };

async function pass(): Promise<void> {
  const added = await watchLatest(deps);
  if (added.length === 0) return log.info("no new tracker records");
  await addUrls(DATA, added.map((p) => p.url));
  await buildDataset(DATA, deps.cache, log);
}

await pass();
while (everyMinutes) {
  await Bun.sleep(everyMinutes * 60_000);
  await pass().catch((e: Error) => log.info("watch pass failed", { reason: e.message.split("\n")[0] }));
}
