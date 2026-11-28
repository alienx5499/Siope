import { cardFor } from "@/lib/server/views";
import { paidFor } from "@/lib/server/receipts";
import { cardPng } from "@/lib/server/cards";
import { policyRoute } from "@/lib/server/policy-route";
import { CACHE_LIVE } from "@/lib/server/cache";

export const runtime = "nodejs";

export const GET = policyRoute(async ({ policy, pool }) => {
  const png = cardPng(await cardFor(policy, await paidFor(policy, pool)));
  return new Response(new Uint8Array(png), { headers: { "content-type": "image/png", "cache-control": CACHE_LIVE } });
});
