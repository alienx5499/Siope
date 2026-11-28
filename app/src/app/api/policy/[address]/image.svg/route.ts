import { renderCard } from "@siope/core/card";
import { cardFor } from "@/lib/server/views";
import { paidFor } from "@/lib/server/receipts";
import { policyRoute } from "@/lib/server/policy-route";
import { CACHE_LIVE } from "@/lib/server/cache";

export const GET = policyRoute(async ({ policy, pool }) => {
  const svg = renderCard(await cardFor(policy, await paidFor(policy, pool)));
  return new Response(svg, {
    headers: { "content-type": "image/svg+xml; charset=utf-8", "cache-control": CACHE_LIVE },
  });
});
