// Cache-Control for data every visitor shares. s-maxage keeps it on the CDN; stale-while-revalidate
// serves the old copy while one request refreshes it. Personal and write routes keep no-store.

/** Built from committed files (dataset, outlines, district prices, token metadata): changes only on deploy. */
export const CACHE_STATIC = "public, max-age=300, s-maxage=86400, stale-while-revalidate=604800";

/** Follows chain state (policy cards and their metadata): a paid card shows up within about 30 s. */
export const CACHE_LIVE = "public, max-age=30, s-maxage=30, stale-while-revalidate=300";
