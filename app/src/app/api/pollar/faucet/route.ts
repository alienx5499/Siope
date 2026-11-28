// 10,000 tUSDC for a Pollar wallet, sent and paid for by the server (a Pollar wallet cannot sign the
// on-chain faucet). One send per Pollar user and per wallet every 24 hours.
import { sponsoredFaucet } from "@siope/core/flows/sponsored";
import { pollar, pollarSession, signInFirst } from "@/lib/server/pollar";

export async function POST() {
  const s = await pollarSession();
  if (!s) return signInFirst();
  const p = await pollar();
  const r = await sponsoredFaucet({ limiter: p.limiter, faucet: p.faucet }, { userId: s.pollar, wallet: s.wallet });
  if (r.state === "limited") return Response.json({ error: "One faucet send per account every 24 hours." }, { status: 429 });
  return Response.json(r);
}
