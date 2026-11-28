// The exact snapshot text attestors hashed, so anyone can recompute the on-chain evidence hash:
// the saved HTML snapshot (fixture mode) or the Firecrawl markdown from the dataset cache.
import { SNAPSHOTS } from "@/lib/server/deps";
import { rawPage } from "@/lib/server/dataset";
import { CACHE_STATIC } from "@/lib/server/cache";

export async function GET(_req: Request, ctx: { params: Promise<{ trackerId: string }> }) {
  const { trackerId } = await ctx.params;
  const text = SNAPSHOTS[trackerId] ?? (await rawPage(trackerId));
  if (!text) return new Response("unknown tracker record", { status: 404 });
  return new Response(text, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": CACHE_STATIC } });
}
