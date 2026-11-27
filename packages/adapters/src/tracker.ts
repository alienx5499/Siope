// Tracker readers: Firecrawl (live, structured JSON) or the saved SFLC.in snapshots (no key needed).
import Firecrawl from "@mendable/firecrawl-js";
import { parseSnapshot } from "@siope/core/model/tracker";
import { recordFromExtraction, SHUTDOWN_SCHEMA, type Extracted } from "@siope/core/model/extraction";
import type { TrackerReading, TrackerSource } from "@siope/core/flows/interfaces";

export const TRACKER_BASE = "https://internetshutdowns.in/india-shutdowns";
/** Tracker id to its public page slug, for the records saved as fixtures. */
export const FIXTURE_SLUGS: Record<string, string> = {
  "1499": "assam-2026",
  "1504": "rajasthan-2026",
  "1509": "bihar-2026",
  "1511": "punjab-2026",
  "1515": "arunachal-pradesh-2026",
};

export function trackerUrl(id: string): string {
  const slug = FIXTURE_SLUGS[id];
  if (!slug) throw new Error(`no known page for tracker record ${id}`);
  return `${TRACKER_BASE}/${id}/${slug}/`;
}

/** Saved tracker snapshots (fixtures/sflc/snapshots.json, from pages fetched on 27 Nov 2026). */
export class FixtureTracker implements TrackerSource {
  constructor(private readonly snapshots: Record<string, string>) {}

  async read(id: string): Promise<TrackerReading> {
    const snapshot = this.snapshots[id];
    if (!snapshot) throw new Error(`no saved snapshot for tracker record ${id}`);
    return { record: parseSnapshot(snapshot, id, trackerUrl(id)), snapshot, via: "fixture" };
  }
}

/** Live: Firecrawl scrape with a JSON schema; the markdown it returns is the evidence snapshot. */
export class FirecrawlTracker implements TrackerSource {
  private readonly client: Firecrawl;
  /** `urls`: tracker id to page URL for any record in the dataset (data/sflc/urls.json). */
  constructor(
    apiKey: string,
    private readonly urls: Readonly<Record<string, string>> = {},
  ) {
    this.client = new Firecrawl({ apiKey });
  }

  async read(id: string): Promise<TrackerReading> {
    const url = this.urls[id] ?? trackerUrl(id);
    const doc = await this.client.scrape(url, {
      formats: ["markdown", { type: "json", schema: SHUTDOWN_SCHEMA, prompt: "Read the Shutdown Snapshot block of this internet shutdown record." }],
    });
    if (!doc.markdown || !doc.json) throw new Error(`Firecrawl returned no markdown or JSON for ${url}`);
    return { record: recordFromExtraction(id, url, doc.json as Extracted), snapshot: doc.markdown, via: "firecrawl" };
  }
}

/** Firecrawl when FIRECRAWL_API_KEY is set, otherwise the saved snapshots (and say so). */
export function trackerFromEnv(snapshots: Record<string, string>, log: (m: string) => void, urls: Readonly<Record<string, string>> = {}): TrackerSource {
  const key = process.env.FIRECRAWL_API_KEY;
  if (key) return new FirecrawlTracker(key, urls);
  log("FIRECRAWL_API_KEY not set: reading saved SFLC.in snapshots (fixtures/sflc/snapshots.json)");
  return new FixtureTracker(snapshots);
}
