/// <reference types="bun" />
// Cache headers for status-bearing responses: a payout or an expiry must never hide behind a CDN copy.
import { describe, expect, test } from "bun:test";
import { CACHE_CURRENT, CACHE_STATIC, CACHE_VERSIONED, cardCacheControl } from "../src/lib/server/cache";

const directives = (h: string): Record<string, string | true> => Object.fromEntries(h.split(",").map((d) => d.trim().split("=")).map(([k, v]) => [k, v ?? true]));

describe("card and metadata cache headers", () => {
  test("un-versioned status answers: at most 1 s on the CDN, never served stale", () => {
    const d = directives(CACHE_CURRENT);
    expect(Number(d["s-maxage"])).toBeLessThanOrEqual(1);
    expect(d["max-age"]).toBe("0");
    expect(d["stale-while-revalidate"]).toBeUndefined();
  });

  test("a request without the current version is redirected, so an old ACTIVE copy is never the answer", () => {
    expect(cardCacheControl(null, "paid-3", true)).toBeNull();
    expect(cardCacheControl("active", "paid-3", true)).toBeNull();
    expect(cardCacheControl("paid-3", "paid-4", true)).toBeNull();
  });

  test("the current version is cached for good once settled, fresh until then", () => {
    expect(cardCacheControl("paid-3", "paid-3", true)).toBe(CACHE_VERSIONED);
    expect(directives(CACHE_VERSIONED).immutable).toBe(true);
    expect(cardCacheControl("paid-3", "paid-3", false)).toBe(CACHE_CURRENT);
  });

  test("shared, status-free data keeps its long cache", () => {
    expect(CACHE_STATIC).toBe("public, max-age=300, s-maxage=86400, stale-while-revalidate=604800");
  });
});
