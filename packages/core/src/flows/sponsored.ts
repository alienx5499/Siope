// Cover and test tokens for a wallet that can only make plain token transfers (a Pollar wallet).
// Every step is safe to retry: the chain's PremiumReceipt decides whether a transfer was spent or refunded.
// A payment the program refuses (pool full, bad terms, premium moved since the quote) goes back automatically.
import { paidTo, referenceOf } from "../model/sponsored";
import type { BuyRequest, CoverIssuer, CoverOrder, FaucetLimiter, FaucetSender, IssueOutcome, OrderStore, PaymentReceipt, PremiumRefund, TransferReader } from "./interfaces";

export type SponsoredBuy = BuyRequest & { signature: string };

export type SponsoredResult =
  | { state: "issued"; policy: string; signature?: string }
  | { state: "pending" }
  | { state: "rejected"; reason: string }
  | { state: "refunded"; reason: string; signature?: string };

/** What a receipt already on chain means for the worker asking. */
function fromReceipt(r: PaymentReceipt, holder: string, reason = "That payment was refunded."): SponsoredResult {
  if (r.holder !== holder) return { state: "rejected", reason: "That payment already bought another policy." };
  return r.refunded || !r.policy ? { state: "refunded", reason } : { state: "issued", policy: r.policy };
}

/** Sends the payment back; a parallel request that refunded first is fine, the receipt says so. */
async function refund(d: { issuer: CoverIssuer }, r: PremiumRefund, reason: string): Promise<SponsoredResult> {
  try {
    return { state: "refunded", reason, signature: await d.issuer.refund(r) };
  } catch (e) {
    const again = await d.issuer.receipt(r.reference);
    if (again) return fromReceipt(again, r.holder, reason);
    throw e;
  }
}

export async function issueSponsoredCover(d: { transfers: TransferReader; issuer: CoverIssuer }, req: SponsoredBuy): Promise<SponsoredResult> {
  const reference = await referenceOf(req.signature);
  // Independent reads, one round trip: the client polls this every 2 s while the payment confirms.
  const [used, t] = await Promise.all([d.issuer.receipt(reference), d.transfers.tokenTransfer(req.signature)]);
  if (used) return fromReceipt(used, req.holder);
  if (!t) return { state: "pending" };
  const paid = paidTo(t, { holder: req.holder, issuer: d.issuer.address, mint: d.issuer.mint });
  if (paid === 0n) return { state: "rejected", reason: "That transaction is not a tUSDC payment from your wallet to Siope." };
  const back = { holder: req.holder, reference, amount: paid };
  const premium = await d.issuer.premium(req.districtCode, req.days, req.dailyCover);
  if (paid !== premium) return refund(d, back, `You paid ${paid} base units; this cover costs ${premium}.`);
  let r: IssueOutcome;
  try {
    const { holder, districtCode, stateCode, days, dailyCover } = req;
    r = await d.issuer.buyFor({ holder, districtCode, stateCode, days, dailyCover, reference, paid });
  } catch (e) {
    // A parallel retry may have landed first; the receipt says so.
    const again = await d.issuer.receipt(reference);
    if (again) return fromReceipt(again, req.holder);
    throw e;
  }
  return r.state === "refused" ? refund(d, back, r.reason) : r;
}

export type SettleDeps = { transfers: TransferReader; issuer: CoverIssuer; orders: OrderStore };

/** Pays out a quoted order with the transfer that funded it; the browser and the webhook both land here. */
export async function settleOrder(d: SettleDeps, order: CoverOrder, signature: string): Promise<SponsoredResult> {
  if (order.policy) return { state: "issued", policy: order.policy };
  if (order.refund) return { state: "refunded", ...order.refund };
  if (order.signature && order.signature !== signature) return { state: "rejected", reason: "This order was paid with another transaction." };
  const { holder, districtCode, stateCode, days, dailyCover } = order;
  const r = await issueSponsoredCover(d, { holder, districtCode, stateCode, days, dailyCover, signature });
  if (r.state === "issued") await d.orders.settle(order.id, signature, r.policy);
  if (r.state === "refunded") await d.orders.refunded(order.id, signature, { reason: r.reason, signature: r.signature });
  return r;
}

export type FaucetResult = { state: "sent"; signature: string } | { state: "limited" };

export async function sponsoredFaucet(d: { limiter: FaucetLimiter; faucet: FaucetSender }, who: { userId: string; wallet: string }): Promise<FaucetResult> {
  if (!(await d.limiter.take(who.userId, who.wallet))) return { state: "limited" };
  try {
    return { state: "sent", signature: await d.faucet.send(who.wallet) };
  } catch (e) {
    await d.limiter.release(who.userId, who.wallet);
    throw e;
  }
}
