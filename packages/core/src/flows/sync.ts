// Keeps a local copy of the tracker's record pages: fetch only what is not cached yet.
import { parseTrackerMarkdown, recordId, type TrackerPage } from "../model/sflc";
import { recordFromExtraction, type Extracted } from "../model/extraction";
import type { Log, TextCache, TrackerCrawler } from "./interfaces";

export type SyncDeps = { crawler: TrackerCrawler; cache: TextCache; log: Log };

/** URLs whose record is not in the cache yet, one per tracker id. */
export async function missing(cache: TextCache, urls: readonly string[]): Promise<string[]> {
  const have = new Set(await cache.keys());
  const byId = new Map<string, string>();
  for (const u of urls) {
    const id = recordId(u);
    if (id && !have.has(id) && !byId.has(id)) byId.set(id, u);
  }
  return [...byId.values()];
}

/** Scrapes the missing pages in batches and caches each as soon as its batch returns (resumable). */
export async function syncPages(deps: SyncDeps, urls: readonly string[], batchSize = 100): Promise<{ fetched: number; skipped: number }> {
  const todo = await missing(deps.cache, urls);
  deps.log.info("tracker sync", { listed: urls.length, cached: urls.length - todo.length, toFetch: todo.length });
  let fetched = 0;
  for (let i = 0; i < todo.length; i += batchSize) {
    const pages = await deps.crawler.scrape(todo.slice(i, i + batchSize));
    for (const p of pages) {
      const id = recordId(p.url);
      if (id && p.markdown) await deps.cache.put(id, p.markdown);
    }
    fetched += pages.length;
    deps.log.info("batch cached", { done: Math.min(i + batchSize, todo.length), of: todo.length });
  }
  return { fetched, skipped: urls.length - todo.length };
}

/**
 * Checks the newest tracker entries. Only records not cached yet are fetched, each with a JSON
 * extraction that must agree with the local parse before it is cached. Running it twice is a no-op.
 */
export async function watchLatest(deps: SyncDeps): Promise<TrackerPage[]> {
  const latest = await deps.crawler.latestUrls();
  const todo = await missing(deps.cache, latest);
  deps.log.info("tracker listing", { listed: latest.length, new: todo.length });
  const added: TrackerPage[] = [];
  for (const url of todo) {
    const got = await deps.crawler.extract(url);
    const page = parseTrackerMarkdown(got.markdown, url);
    const disagree = crossCheck(page, got.json as Extracted);
    if (disagree) {
      deps.log.info("extraction disagrees with page, not cached", { url, field: disagree });
      continue;
    }
    await deps.cache.put(page.trackerId, got.markdown);
    deps.log.info("new tracker record", { id: page.trackerId, state: page.state, districts: page.districts.join(", ") });
    added.push(page);
  }
  return added;
}

/** The field where the JSON extraction and the local parse disagree, or null when they agree. */
export function crossCheck(page: TrackerPage, json: Extracted): string | null {
  if (json.state.trim() !== page.state) return "state";
  if (page.start === null || page.end === null) return null; // no window on the page: nothing to settle on
  const r = recordFromExtraction(page.trackerId, page.url, json);
  if (r.start !== page.start || r.end !== page.end) return "window";
  return r.districts.join(",") === page.districts.join(",") ? null : "districts";
}
