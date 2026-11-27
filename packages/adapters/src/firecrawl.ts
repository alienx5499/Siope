// Firecrawl behind the crawler and document ports: map, batch scrape, JSON extraction, PDF parse.
import Firecrawl from "@mendable/firecrawl-js";
import { SHUTDOWN_SCHEMA } from "@siope/core/model/extraction";
import { ORDER_SCHEMA } from "@siope/core/model/order";
import { recordId } from "@siope/core/model/sflc";
import type { DocumentReader, ScrapedPage, TrackerCrawler } from "@siope/core/flows/interfaces";

const SITE = "https://internetshutdowns.in";
const LISTING = `${SITE}/india-shutdowns/`;
/** Polite: at most this many tracker pages in flight on Firecrawl's side. */
const MAX_CONCURRENCY = 4;

const records = (urls: readonly string[]) => [...new Set(urls.filter((u) => recordId(u)))];

export function firecrawlFromEnv(): Firecrawl {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) throw new Error("FIRECRAWL_API_KEY is not set");
  return new Firecrawl({ apiKey });
}

/** Retries a call that hit Firecrawl's per-minute limit, waiting out the minute; other errors pass through. */
async function rateLimited<T>(call: () => Promise<T>, tries = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await call();
    } catch (e) {
      if (i >= tries || !/rate limit/i.test((e as Error).message)) throw e;
      await new Promise((r) => setTimeout(r, 30_000 * i));
    }
  }
}

export class FirecrawlCrawler implements TrackerCrawler {
  constructor(private readonly fc: Firecrawl) {}

  async recordUrls(): Promise<string[]> {
    const map = await this.fc.map(SITE, { search: "india-shutdowns", sitemap: "include", limit: 5000 });
    return records(map.links.map((l) => l.url));
  }

  async latestUrls(): Promise<string[]> {
    const doc = await this.fc.scrape(LISTING, { formats: ["links"], maxAge: 0 });
    return records(doc.links ?? []);
  }

  async scrape(urls: string[]): Promise<ScrapedPage[]> {
    const job = await this.fc.batchScrape(urls, {
      options: { formats: ["markdown"], onlyMainContent: false },
      maxConcurrency: MAX_CONCURRENCY,
      ignoreInvalidURLs: true,
      pollInterval: 5,
    });
    if (job.status !== "completed") throw new Error(`Firecrawl batch ${job.id} ended ${job.status}`);
    return job.data.flatMap((d) => {
      const url = d.metadata?.sourceURL ?? d.metadata?.url;
      return url && d.markdown ? [{ url, markdown: d.markdown }] : [];
    });
  }

  async extract(url: string): Promise<ScrapedPage & { json: unknown }> {
    const doc = await this.fc.scrape(url, {
      formats: ["markdown", { type: "json", schema: SHUTDOWN_SCHEMA, prompt: "Read the Shutdown Snapshot block of this internet shutdown record." }],
      onlyMainContent: false,
    });
    if (!doc.markdown || !doc.json) throw new Error(`Firecrawl returned no markdown or JSON for ${url}`);
    return { url, markdown: doc.markdown, json: doc.json };
  }
}

/** Government order PDFs: Firecrawl parses the exact bytes we hashed, first pages only. */
export class FirecrawlDocuments implements DocumentReader {
  constructor(
    private readonly fc: Firecrawl,
    private readonly maxPages = 2,
  ) {}

  async read(bytes: Uint8Array, filename: string): Promise<{ markdown: string; json: unknown }> {
    const doc = await rateLimited(() => this.fc.parse(
      { data: bytes, filename, contentType: "application/pdf" },
      {
        formats: ["markdown", { type: "json", schema: ORDER_SCHEMA, prompt: "Read this Indian government order suspending internet services." }],
        parsers: [{ type: "pdf", maxPages: this.maxPages }],
      }),
    );
    return { markdown: doc.markdown ?? "", json: doc.json ?? null };
  }
}
