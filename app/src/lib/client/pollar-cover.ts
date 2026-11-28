"use client";
// Cover and test tokens for a Pollar wallet: the worker only makes a tUSDC transfer; Siope's issuer
// buys the policy for their wallet once the transfer is confirmed on chain.
import type { SponsoredResult } from "@siope/core/flows/sponsored";
import { postJson, type PaymentRequest } from "./pollar";

type Order = PaymentRequest & { id: string; premium: string };
const POLLS = 45;
const POLL_MS = 2_000;

export async function buyWithPollar(
  pay: (p: PaymentRequest) => Promise<string>,
  req: { pool: string; districtCode: number; days: number; daily: number },
): Promise<{ policy: string; signature: string }> {
  const order = await postJson<Order>("/api/pollar/orders", req);
  if (!order.ok) throw new Error(order.body.error ?? "Could not quote this cover.");
  const { id, destination, mint, premium } = order.body;
  const signature = await pay({ destination, mint, amount: premium });
  for (let i = 0; i < POLLS; i++) {
    const r = await postJson<SponsoredResult>(`/api/pollar/orders/${id}`, { signature });
    if (r.body.state === "issued") return { policy: r.body.policy, signature };
    if (r.status !== 202) throw new Error(r.body.state === "rejected" ? r.body.reason : (r.body.error ?? "Siope could not issue the policy."));
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new Error(`Payment ${signature} is sent; the policy is still being issued. Check your policies in a minute (do not pay again).`);
}

export async function pollarFaucet(): Promise<string> {
  const r = await postJson<{ signature: string }>("/api/pollar/faucet");
  if (!r.ok) throw new Error(r.body.error ?? "Faucet failed.");
  return r.body.signature;
}
