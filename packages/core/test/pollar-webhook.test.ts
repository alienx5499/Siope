import { describe, expect, test } from "bun:test";
import { handlePollarWebhook } from "../src/flows/pollar-webhook";
import { settleOrder } from "../src/flows/sponsored";
import type { CoverIssuer, CoverOrder, OrderStore, PaymentReceipt } from "../src/flows/interfaces";
import { pollarSignature, verifyPollarSignature } from "../src/model/pollar-webhook";
import type { TokenTransfer } from "../src/model/sponsored";

const SECRET = "whsec_test";
const [W, I, M] = ["worker", "issuer", "tusdc"];
const paid30: TokenTransfer = {
  ok: true,
  pre: [{ owner: W, mint: M, amount: 100n }, { owner: I, mint: M, amount: 0n }],
  post: [{ owner: W, mint: M, amount: 70n }, { owner: I, mint: M, amount: 30n }],
};
const order = (): CoverOrder => ({ id: "o1", pool: "demo", holder: W, districtCode: 208, stateCode: 10, days: 30, dailyCover: 50n, premium: 30n });

function world() {
  const orders = new Map<string, CoverOrder>([["o1", order()]]);
  const store: OrderStore = {
    create: async (o) => void orders.set(o.id, o),
    get: async (id) => orders.get(id) ?? null,
    latestOpen: async (h) => [...orders.values()].find((o) => o.holder === h && !o.signature) ?? null,
    settle: async (id, signature, policy) => void orders.set(id, { ...orders.get(id)!, signature, policy }),
    refunded: async (id, signature, refund) => void orders.set(id, { ...orders.get(id)!, signature, refund }),
  };
  const receipts = new Map<string, PaymentReceipt>();
  let buys = 0;
  const issuer: CoverIssuer = {
    address: I,
    mint: M,
    premium: async () => 30n,
    receipt: async (r) => receipts.get(r.join()) ?? null,
    buyFor: async (o) => (buys++, receipts.set(o.reference.join(), { policy: "pol1", holder: o.holder, refunded: false }), { state: "issued", policy: "pol1", signature: "buy1" }),
    refund: async () => Promise.reject(new Error("no refund expected")),
  };
  const seen = new Set<string>();
  const deps = {
    secret: SECRET,
    events: { firstSeen: async (id: string) => !seen.has(id) && !!seen.add(id) },
    orders: store,
    transfers: { tokenTransfer: async () => paid30 },
    issuerAddress: I,
    issuerFor: () => issuer,
  };
  return { deps, orders, buys: () => buys, issuer, store };
}

const payment = JSON.stringify({ event: "payment.sent", timestamp: "2026-11-28T12:00:00Z", data: { txHash: "sig1", from: W, to: I, asset: "tUSDC", amount: "30" } });

test("signature is sha256=<hex HMAC of the raw body> and only the exact header passes", async () => {
  const sig = await pollarSignature(payment, SECRET);
  expect(sig).toMatch(/^sha256=[0-9a-f]{64}$/);
  expect(await verifyPollarSignature(payment, sig, SECRET)).toBe(true);
  expect(await verifyPollarSignature(payment, sig, "other")).toBe(false);
  expect(await verifyPollarSignature(`${payment} `, sig, SECRET)).toBe(false);
  expect(await verifyPollarSignature(payment, sig.slice(0, -1), SECRET)).toBe(false);
});

describe("handlePollarWebhook", () => {
  test("a signed payment to the issuer settles the payer's open order once", async () => {
    const w = world();
    const sig = await pollarSignature(payment, SECRET);
    const first = await handlePollarWebhook(w.deps, payment, sig);
    expect(first).toEqual({ status: 200, body: { received: true, order: "o1", state: "issued" } });
    expect(w.orders.get("o1")).toMatchObject({ signature: "sig1", policy: "pol1" });
    const replay = await handlePollarWebhook(w.deps, payment, sig);
    expect(replay.body).toEqual({ received: true, duplicate: true });
    expect(w.buys()).toBe(1);
  });
  test("a bad signature is refused before anything is read", async () => {
    const w = world();
    expect((await handlePollarWebhook(w.deps, payment, "sha256=00")).status).toBe(401);
    expect(w.buys()).toBe(0);
  });
  test("events that are not premium payments are acknowledged and ignored", async () => {
    const w = world();
    const other = JSON.stringify({ event: "payment.sent", data: { txHash: "s2", from: W, to: "someone" } });
    expect(await handlePollarWebhook(w.deps, other, await pollarSignature(other, SECRET))).toEqual({ status: 200, body: { received: true } });
    expect((await handlePollarWebhook(w.deps, "nope", await pollarSignature("nope", SECRET))).status).toBe(400);
    expect(w.buys()).toBe(0);
  });
});

describe("settleOrder", () => {
  test("browser and webhook settle the same order to one policy", async () => {
    const w = world();
    const d = { transfers: w.deps.transfers, issuer: w.issuer, orders: w.store };
    expect((await settleOrder(d, order(), "sig1")).state).toBe("issued");
    expect(await settleOrder(d, (await w.store.get("o1"))!, "sig1")).toEqual({ state: "issued", policy: "pol1" });
    expect((await settleOrder(d, { ...order(), signature: "sig1" }, "sig9")).state).toBe("rejected");
    expect(w.buys()).toBe(1);
  });
});
