import type { NextConfig } from "next";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

const config: NextConfig = {
  turbopack: { root },
  outputFileTracingRoot: root,
  serverExternalPackages: ["@resvg/resvg-js", "@mendable/firecrawl-js"],
  // the committed raw tracker markdown, read at request time by the evidence route
  outputFileTracingIncludes: { "/api/evidence/[trackerId]": ["../data/sflc/raw.json.gz"] },
  transpilePackages: ["@siope/core", "@siope/adapters", "@siope/client"],
};

export default config;
