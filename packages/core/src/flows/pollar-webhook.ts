// Pollar webhook delivery: verify, drop repeats, and settle the payer's open order through the same
// path the browser uses. The on-chain transfer check inside settleOrder stays the final proof.
import { eventId, premiumPayment, verifyPollarSignature, type PollarEvent } from "../model/pollar-webhook";
import type { CoverIssuer, EventLog, OrderStore, TransferReader } from "./interfaces";
import { settleOrder } from "./sponsored";

export type WebhookDeps = {
  secret: string;
  events: EventLog;
  orders: OrderStore;
  transfers: TransferReader;
  /** The issuer key is the same on every pool; orders name their pool. */
  issuerAddress: string;
  issuerFor(pool: string): CoverIssuer;
};

export type WebhookAnswer = { status: number; body: Record<string, unknown> };

export async function handlePollarWebhook(d: WebhookDeps, payload: string, signature: string): Promise<WebhookAnswer> {
  if (!(await verifyPollarSignature(payload, signature, d.secret))) return { status: 401, body: { error: "invalid signature" } };
  let e: PollarEvent;
  try {
    e = JSON.parse(payload) as PollarEvent;
  } catch {
    return { status: 400, body: { error: "body is not JSON" } };
  }
  if (!(await d.events.firstSeen(await eventId(payload, e)))) return { status: 200, body: { received: true, duplicate: true } };
  const pay = premiumPayment(e, d.issuerAddress);
  const order = pay && (await d.orders.latestOpen(pay.holder));
  if (!pay || !order) return { status: 200, body: { received: true } };
  const r = await settleOrder({ transfers: d.transfers, issuer: d.issuerFor(order.pool), orders: d.orders }, order, pay.signature);
  return { status: 200, body: { received: true, order: order.id, state: r.state } };
}
