// Settle an order with the tUSDC transfer the worker made from their Pollar wallet. Safe to call again:
// 202 while the transfer is not confirmed, then the same policy every time. A paid order the program
// refuses is refunded to the worker's wallet (409, state "refunded", with the reason).
import { isSignature } from "@solana/kit";
import { settleOrder } from "@siope/core/flows/sponsored";
import { pollar, pollarSession, signInFirst } from "@/lib/server/pollar";

const STATUS = { issued: 200, pending: 202, rejected: 409, refunded: 409 } as const;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await pollarSession();
  if (!s) return signInFirst();
  const { signature } = (await req.json().catch(() => ({}))) as { signature?: string };
  if (!signature || !isSignature(signature)) return Response.json({ error: "missing or malformed transaction signature" }, { status: 400 });
  const p = await pollar();
  const order = await p.orders.get((await params).id);
  if (!order || order.holder !== s.wallet) return Response.json({ error: "no such order for this wallet" }, { status: 404 });
  const r = await settleOrder({ transfers: p.transfers, issuer: p.issuerFor(order.pool), orders: p.orders }, order, signature);
  // `error` carries the reason for clients that only read errors.
  const body = r.state === "refunded" ? { ...r, error: `${r.reason} Your payment was sent back to your wallet.` } : r;
  return Response.json(body, { status: STATUS[r.state] });
}
