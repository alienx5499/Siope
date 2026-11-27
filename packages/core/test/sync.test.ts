import { describe, expect, test } from "bun:test";
import { crossCheck, missing, syncPages, watchLatest } from "../src/flows/sync";
import { readOrders } from "../src/flows/orders";
import type { TextCache, TrackerCrawler } from "../src/flows/interfaces";

class MemCache implements TextCache {
  m = new Map<string, string>();
  async get(k: string) {
    return this.m.get(k) ?? null;
  }
  async put(k: string, t: string) {
    this.m.set(k, t);
  }
  async keys() {
    return [...this.m.keys()];
  }
}
const log = { info: () => {} };
const u = (id: string) => `https://internetshutdowns.in/india-shutdowns/${id}/bihar-2026/`;
const page = (state: string) => `| State | ${state} |\n| District(s) | Muzaffarpur |\n| Shutdown Window | 24 Jul 2026 12:00<br> -<br> 26 Jul 2026 10:00 |`;
const json = { state: "Bihar", district: "Muzaffarpur", start: "24 Jul 2026 12:00", end: "26 Jul 2026 10:00" };

function crawler(latest: string[], calls: string[][]): TrackerCrawler {
  return {
    recordUrls: async () => [],
    latestUrls: async () => latest,
    scrape: async (urls) => (calls.push(urls), urls.map((url) => ({ url, markdown: page("Bihar") }))),
    extract: async (url) => (calls.push([url]), { url, markdown: page("Bihar"), json: url.includes("/9/") ? { ...json, start: "25 Jul 2026 12:00" } : json }),
  };
}

describe("tracker sync", () => {
  test("only uncached records are scraped, in batches, and a rerun scrapes nothing", async () => {
    const cache = new MemCache();
    await cache.put("1", "x");
    const calls: string[][] = [];
    const deps = { crawler: crawler([], calls), cache, log };
    expect(await missing(cache, [u("1"), u("2"), u("2"), "https://example.com"])).toEqual([u("2")]);
    await syncPages(deps, [u("1"), u("2"), u("3"), u("4")], 2);
    expect(calls).toEqual([[u("2"), u("3")], [u("4")]]);
    await syncPages(deps, [u("1"), u("2"), u("3"), u("4")], 2);
    expect(calls.length).toBe(2);
  });

  test("watcher caches new records whose extraction agrees, and is idempotent", async () => {
    const cache = new MemCache();
    const calls: string[][] = [];
    const deps = { crawler: crawler([u("8"), u("9")], calls), cache, log };
    const added = await watchLatest(deps);
    expect(added.map((p) => p.trackerId)).toEqual(["8"]); // 9's extraction disagrees on the window
    expect(await cache.keys()).toEqual(["8"]);
    calls.length = 0;
    await watchLatest(deps);
    expect(calls).toEqual([[u("9")]]); // 8 is cached; 9 is retried until it agrees
  });

  test("cross-check names the disagreeing field", () => {
    const p = { trackerId: "1", url: u("1"), state: "Bihar", districts: ["Muzaffarpur"], start: 1, end: 2 } as never;
    expect(crossCheck(p, { ...json, state: "Assam" })).toBe("state");
  });
});

test("orders: PDF bytes are hashed, fields extracted, cached orders skipped", async () => {
  const cache = new MemCache();
  const fetched: string[] = [];
  const deps = {
    cache,
    log,
    download: async (url: string) => (fetched.push(url), new TextEncoder().encode("%PDF-1.4 order")),
    reader: { read: async () => ({ markdown: "Order No. 1 by the DM", json: { document_type: "government order", order_number: "No. 1", issuing_authority: "DM" } }) },
  };
  const rows = [{ trackerId: "1", start: 5, orderPdf: "https://x/1.pdf" }];
  const [o] = await readOrders(deps, rows, 10);
  expect(o.pdfSha256).toBe(new Bun.CryptoHasher("sha256").update("%PDF-1.4 order").digest("hex"));
  expect([o.orderNumber, o.authority, o.bytes]).toEqual(["No. 1", "DM", 14]);
  expect(await readOrders(deps, rows, 10)).toEqual([]);
  expect(fetched.length).toBe(1);
});
