// Pollar webhooks (documented as `upcoming`): HMAC-SHA256 of the raw body with the webhook secret,
// sent as `X-Pollar-Signature: sha256=<hex>`. A payment event only names a transaction to look at;
// the chain stays the proof of what was paid.
import { sha256, toHex } from "./evidence";

const enc = new TextEncoder();

export async function pollarSignature(payload: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return `sha256=${toHex(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(payload))))}`;
}

/** Constant-time comparison of the header against the expected signature. */
export async function verifyPollarSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const expected = enc.encode(await pollarSignature(payload, secret));
  const got = enc.encode(header);
  let diff = expected.length ^ got.length;
  for (let i = 0; i < expected.length; i++) diff |= expected[i]! ^ (got[i] ?? 0);
  return diff === 0;
}

export type PollarEvent = { event?: string; timestamp?: string; data?: { txHash?: string; from?: string; to?: string } };

/** The documented payload has no event id: the event name and tx hash identify it, else the body's hash. */
export async function eventId(payload: string, e: PollarEvent): Promise<string> {
  return e.event && e.data?.txHash ? `${e.event}:${e.data.txHash}` : toHex(await sha256(payload));
}

/** A payment from a worker to the issuer: the transaction to check and who paid. */
export function premiumPayment(e: PollarEvent, issuer: string): { signature: string; holder: string } | null {
  const d = e.data;
  const payment = e.event === "payment.sent" || e.event === "payment.received";
  return payment && d?.txHash && d.from && d.to === issuer ? { signature: d.txHash, holder: d.from } : null;
}
