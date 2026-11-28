// Card snapshots: on each status change the rendered card is stored (Supabase bucket "policy-cards" or local files),
// under its version ("paid-3"), so a stored file never changes and a second payout gets a new one.
import "server-only";
import { Resvg } from "@resvg/resvg-js";
import { renderCard, type PolicyCard } from "@siope/core/card";
import { deps } from "./deps";

export function cardPng(card: PolicyCard): Uint8Array {
  return new Resvg(renderCard(card), { fitTo: { mode: "width", value: 1024 }, font: { loadSystemFonts: true } }).render().asPng();
}

export async function snapshotCard(card: PolicyCard, version: string): Promise<string[]> {
  const { cards, records } = deps();
  const base = `${card.policy}/${version}`;
  const urls = await Promise.all([
    cards.put(`${base}.svg`, new TextEncoder().encode(renderCard(card)), "image/svg+xml"),
    cards.put(`${base}.png`, cardPng(card), "image/png"),
  ]);
  await records?.recordCard(card.policy, card.status, urls[1], urls[0]).catch((err: Error) => console.error("card index write failed", err.message));
  return urls;
}

/** Public URL of a stored snapshot when Supabase holds it; null means use the live route. */
export async function storedSnapshot(policy: string, version: string): Promise<string | null> {
  const url = process.env.SUPABASE_URL;
  if (!url) return null;
  const public_ = `${url}/storage/v1/object/public/policy-cards/${policy}/${version}.png`;
  const head = await fetch(public_, { method: "HEAD" }).catch(() => null);
  return head?.ok ? public_ : null;
}
