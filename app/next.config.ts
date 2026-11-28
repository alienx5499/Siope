import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";
import { CACHE_STATIC } from "./src/lib/server/cache";

const root = fileURLToPath(new URL("..", import.meta.url));

const config: NextConfig = {
  turbopack: { root },
  outputFileTracingRoot: root,
  serverExternalPackages: ["@resvg/resvg-js", "@mendable/firecrawl-js"],
  // the committed raw tracker markdown, read at request time by the evidence route
  outputFileTracingIncludes: {
    "/api/evidence/[trackerId]": ["../data/sflc/raw.json.gz"],
    // the card art, read from disk by the routes that draw policy cards
    "/api/**/*": ["./public/nft/card-art.jpg", "./fonts/*.ttf"],
  },
  transpilePackages: ["@siope/core", "@siope/adapters", "@siope/client"],
  // card art and the token logo in public/ are shared by every visitor
  headers: async () =>
    ["/nft/:path*", "/token/:path*"].map((source) => ({ source, headers: [{ key: "Cache-Control", value: CACHE_STATIC }] })),
};

export default config;
