// Cache-Control for data every visitor shares. s-maxage keeps it on the CDN; stale-while-revalidate
// serves the old copy while one request refreshes it. Personal and write routes keep no-store.

/** Built from committed files (dataset, outlines, district prices, token metadata): changes only on deploy. */
export const CACHE_STATIC = "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800";

/** A card image whose URL carries its version (?v=active, ?v=paid-3): that picture never changes, so it is cached for good. */
export const CACHE_VERSIONED = "public, max-age=31536000, s-maxage=31536000, immutable";

/**
 * Status-bearing answers without a version in the URL (metadata.json, the bare image URL): at most one second
 * on the CDN and no stale-while-revalidate, so a payout or an expiry shows on the next request.
 */
export const CACHE_CURRENT = "public, max-age=0, s-maxage=1, must-revalidate";

/**
 * Cache-Control for a card image request: null means "redirect to the current version". The current version
 * is cached for good once settled (a paid card drawn with its receipts); otherwise it is answered fresh.
 */
export function cardCacheControl(requested: string | null, current: string, settled: boolean): string | null {
  if (requested !== current) return null;
  return settled ? CACHE_VERSIONED : CACHE_CURRENT;
}
