"use client";
// Cover and test tokens for a Pollar wallet: the worker only makes a tUSDC transfer; Siope's issuer
// buys the policy for their wallet once the transfer is confirmed on chain.
import type { SponsoredResult } from "@siope/core/flows/sponsored";
import { pollUntil, type PollPlan } from "@siope/core/flows/concurrency";
import { postJson, type PaymentRequest } from "./pollar";

type Order = PaymentRequest & { id: string; premium: string };
/** The server answers 202 until the payment confirms; ask again soon, then less often (as long as the old 45 x 2 s). */
const ORDER_POLL: PollPlan = { firstMs: 500, maxMs: 2_000, timeoutMs: 90_000 };

export async function buyWithPollar(
  pay: (p: PaymentRequest) => Promise<string>,
  req: { pool: string; districtCode: number; days: number; daily: number },
  progress: (message: string) => void = () => {},
): Promise<{ policy: string; signature: string }> {
  progress("Quoting your cover…");
  const order = await postJson<Order>("/api/pollar/orders", req);
  if (!order.ok) throw new Error(order.body.error ?? "Could not quote this cover.");
  const { id, destination, mint, premium } = order.body;
  progress("Pollar is asking you to approve the tUSDC payment…");
  const signature = await pay({ destination, mint, amount: premium });
  progress("Payment sent. Siope is issuing your policy on chain, usually within a few seconds…");
  const policy = await pollUntil(async () => {
    const r = await postJson<SponsoredResult>(`/api/pollar/orders/${id}`, { signature });
    if (r.body.state === "issued") return r.body.policy;
    if (r.status !== 202) throw new Error(r.body.state === "rejected" ? r.body.reason : (r.body.error ?? "Siope could not issue the policy."));
    return undefined;
  }, ORDER_POLL);
  if (!policy) throw new Error(`Payment ${signature} is sent; the policy is still being issued. Check your policies in a minute (do not pay again).`);
  return { policy, signature };
}

export async function pollarFaucet(): Promise<string> {
  const r = await postJson<{ signature: string }>("/api/pollar/faucet");
  if (!r.ok) throw new Error(r.body.error ?? "Faucet failed.");
  return r.body.signature;
}
