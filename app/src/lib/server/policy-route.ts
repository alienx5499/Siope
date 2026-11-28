// Shared shape of the /api/policy/[address]/* routes: resolve the policy or answer 404.
import "server-only";
import type { PolicyView } from "@siope/core/flows/interfaces";
import type { PolicyCard } from "@siope/core/card";
import type { PoolName } from "@siope/core/flows/lookup";
import { cardFor, cardState, findPolicy } from "./views";
import { paidFor } from "./receipts";
import { CACHE_CURRENT, cardCacheControl } from "./cache";

type Found = { policy: PolicyView; pool: PoolName; address: string };

export function policyRoute(handler: (found: Found, req: Request) => Promise<Response>) {
  return async (req: Request, ctx: { params: Promise<{ address: string }> }) => {
    const { address } = await ctx.params;
    const found = await findPolicy(address);
    if (!found) return new Response("policy not found", { status: 404 });
    return handler({ ...found, address }, req);
  };
}

/** Card URL for the current state: the version in the query string is the CDN cache key. */
export function cardUrl(address: string, version: string, file: "image.svg" | "card.png" = "image.svg"): string {
  return `/api/policy/${address}/${file}?v=${encodeURIComponent(version)}`;
}

/**
 * A card image route. Only a request whose ?v= matches the policy's current version gets the picture, cached
 * for good; any other request is sent to the current version, so a stale status never sits behind a URL.
 */
export function cardRoute(file: "image.svg" | "card.png", draw: (card: PolicyCard) => { body: BodyInit; type: string }) {
  return policyRoute(async ({ policy, pool, address }, req) => {
    const { version } = cardState(policy);
    const requested = new URL(req.url).searchParams.get("v");
    if (cardCacheControl(requested, version, true) === null) {
      return new Response(null, { status: 307, headers: { location: cardUrl(address, version, file), "cache-control": CACHE_CURRENT } });
    }
    const card = await cardFor(policy, await paidFor(policy, pool));
    // A paid card whose receipts are not readable yet is drawn without its stamp: never pin that one.
    const cacheControl = cardCacheControl(requested, version, card.status !== "paid" || card.paid !== undefined)!;
    const { body, type } = draw(card);
    return new Response(body, { headers: { "content-type": type, "cache-control": cacheControl } });
  });
}
