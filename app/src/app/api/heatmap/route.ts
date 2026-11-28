// District outlines and hover text for the landing-page heatmap, built at build time and cached.
// Loaded by the browser after the page, so the outlines are not in the page HTML twice.
import { heatmapData } from "@/lib/server/heatmap";

export const dynamic = "force-static";

export function GET() {
  return Response.json(heatmapData(), { headers: { "cache-control": "public, max-age=3600, stale-while-revalidate=86400" } });
}
