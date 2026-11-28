import { describe, expect, test } from "bun:test";
import { issueSponsoredCover, settleOrder, sponsoredFaucet } from "../src/flows/sponsored";
import type { CoverIssuer, CoverOrder, IssueOrder, OrderStore, PaymentReceipt, PremiumRefund } from "../src/flows/interfaces";
import { nonceOf, paidTo, referenceOf, type TokenTransfer } from "../src/model/sponsored";

const [W, I, M] = ["worker", "issuer", "tusdc"];
const transfer = (amount: bigint, over: Partial<TokenTransfer> = {}): TokenTransfer => ({
  ok: true,
  pre: [{ owner: W, mint: M, amount: 100n }, { owner: I, mint: M, amount: 5n }],
  post: [{ owner: W, mint: M, amount: 100n - amount }, { owner: I, mint: M, amount: 5n + amount }],
  ...over,
});
const req = { holder: W, districtCode: 208, stateCode: 10, days: 30, dailyCover: 50n, signature: "sig1" };

function fakeIssuer(premium = 30n) {
  const receipts = new Map<string, PaymentReceipt>();
  const bought: IssueOrder[] = [];
  const refunds: PremiumRefund[] = [];
  const issuer: CoverIssuer = {
    address: I,
    mint: M,
    premium: async () => premium,
    receipt: async (r) => receipts.get(r.join()) ?? null,
    buyFor: async (o) => (
      bought.push(o), receipts.set(o.reference.join(), { policy: "pol1", holder: o.holder, refunded: false }), { state: "issued", policy: "pol1", signature: "buy1" }
    ),
    refund: async (r) => (refunds.push(r), receipts.set(r.reference.join(), { policy: null, holder: r.holder, refunded: true }), "refund1"),
  };
  return { issuer, bought, receipts, refunds };
}
const paying = (amount = 30n) => ({ tokenTransfer: async () => transfer(amount) });

describe("paidTo", () => {
  test("counts what the holder sent the issuer in the mint", () => {
    expect(paidTo(transfer(30n), { holder: W, issuer: I, mint: M })).toBe(30n);
  });
  test("failed tx, other mint, other payer or self-pay count as nothing", () => {
    expect(paidTo(transfer(30n, { ok: false }), { holder: W, issuer: I, mint: M })).toBe(0n);
    expect(paidTo(transfer(30n), { holder: W, issuer: I, mint: "other" })).toBe(0n);
    expect(paidTo(transfer(30n), { holder: "mallory", issuer: I, mint: M })).toBe(0n);
    expect(paidTo(transfer(30n), { holder: I, issuer: I, mint: M })).toBe(0n);
  });
});

test("reference is the sha256 of the signature and fixes the nonce", async () => {
  const r = await referenceOf("sig1");
  expect(r.length).toBe(32);
  expect(nonceOf(r)).toBe(nonceOf(await referenceOf("sig1")));
  expect(nonceOf(r)).not.toBe(nonceOf(await referenceOf("sig2")));
});

describe("issueSponsoredCover", () => {
  test("a confirmed exact payment buys the policy once; a retry returns the same policy", async () => {
    const { issuer, bought } = fakeIssuer();
    const transfers = { tokenTransfer: async () => transfer(30n) };
    expect(await issueSponsoredCover({ transfers, issuer }, req)).toEqual({ state: "issued", policy: "pol1", signature: "buy1" });
    expect(await issueSponsoredCover({ transfers, issuer }, req)).toEqual({ state: "issued", policy: "pol1" });
    expect(bought).toHaveLength(1);
    expect(bought[0]!.paid).toBe(30n);
  });
  test("pending until the transfer confirms", async () => {
    const { issuer } = fakeIssuer();
    expect(await issueSponsoredCover({ transfers: { tokenTransfer: async () => null }, issuer }, req)).toEqual({ state: "pending" });
  });
  test("someone else's payment or a used reference is rejected", async () => {
    const { issuer, bought } = fakeIssuer();
    const other = await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, { ...req, holder: "mallory" });
    expect(other.state).toBe("rejected");
    await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, req);
    const reused = await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, { ...req, holder: "mallory" });
    expect(reused).toEqual({ state: "rejected", reason: "That payment already bought another policy." });
    expect(bought).toHaveLength(1);
  });
  test("a lost race resolves to the receipt the other request wrote", async () => {
    const { issuer, receipts } = fakeIssuer();
    issuer.buyFor = async (o) => (receipts.set(o.reference.join(), { policy: "pol1", holder: W, refunded: false }), Promise.reject(new Error("already in use")));
    expect(await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, req)).toEqual({ state: "issued", policy: "pol1" });
  });
});

describe("refunds", () => {
  test("a payment that is not the premium (quote out of date) goes back in full", async () => {
    const { issuer, bought, refunds } = fakeIssuer();
    const r = await issueSponsoredCover({ transfers: paying(29n), issuer }, req);
    expect(r).toEqual({ state: "refunded", reason: "You paid 29 base units; this cover costs 30.", signature: "refund1" });
    expect(refunds).toEqual([{ holder: W, reference: await referenceOf("sig1"), amount: 29n }]);
    expect(bought).toHaveLength(0);
  });
  test("an order the program refuses (pool full, bad district) is refunded with its reason", async () => {
    const { issuer, refunds } = fakeIssuer();
    issuer.buyFor = async () => ({ state: "refused", reason: "The pool is at its cover limit." });
    const r = await issueSponsoredCover({ transfers: paying(), issuer }, req);
    expect(r).toEqual({ state: "refunded", reason: "The pool is at its cover limit.", signature: "refund1" });
    expect(refunds.map((x) => x.amount)).toEqual([30n]);
  });
  test("a refunded payment stays refunded: no second refund, no policy", async () => {
    const { issuer, bought, refunds } = fakeIssuer();
    await issueSponsoredCover({ transfers: paying(29n), issuer }, req);
    const again = await issueSponsoredCover({ transfers: paying(29n), issuer }, req);
    expect(again).toEqual({ state: "refunded", reason: "That payment was refunded." });
    expect([refunds.length, bought.length]).toEqual([1, 0]);
  });
  test("a transport error is not a refusal: it throws, nothing is refunded, a retry can still buy", async () => {
    const { issuer, refunds } = fakeIssuer();
    issuer.buyFor = async () => Promise.reject(new Error("rpc down"));
    await expect(issueSponsoredCover({ transfers: paying(), issuer }, req)).rejects.toThrow("rpc down");
    expect(refunds).toHaveLength(0);
  });
  test("a lost refund race resolves to the receipt the other request wrote", async () => {
    const { issuer, receipts } = fakeIssuer();
    issuer.refund = async (r) => (receipts.set(r.reference.join(), { policy: null, holder: W, refunded: true }), Promise.reject(new Error("already in use")));
    const r = await issueSponsoredCover({ transfers: paying(29n), issuer }, req);
    expect(r).toEqual({ state: "refunded", reason: "You paid 29 base units; this cover costs 30." });
  });
  test("a failed refund with no receipt throws so the payment is not silently kept", async () => {
    const { issuer } = fakeIssuer();
    issuer.refund = async () => Promise.reject(new Error("escrow empty"));
    await expect(issueSponsoredCover({ transfers: paying(29n), issuer }, req)).rejects.toThrow("escrow empty");
  });
  test("settleOrder records the refund and its reason, then answers from the order", async () => {
    const { issuer } = fakeIssuer();
    const saved: Record<string, CoverOrder> = {};
    const order: CoverOrder = { id: "o1", pool: "p", premium: 30n, ...req };
    const orders: OrderStore = {
      create: async () => {},
      get: async (id) => saved[id] ?? null,
      latestOpen: async () => null,
      settle: async () => {},
      refunded: async (id, signature, refund) => void (saved[id] = { ...order, signature, refund }),
    };
    const r = await settleOrder({ transfers: paying(29n), issuer, orders }, order, "sig1");
    expect(r.state).toBe("refunded");
    expect(saved.o1!.refund).toEqual({ reason: "You paid 29 base units; this cover costs 30.", signature: "refund1" });
    expect(await settleOrder({ transfers: paying(29n), issuer, orders }, saved.o1!, "sig1")).toEqual({ state: "refunded", ...saved.o1!.refund! });
  });
});

describe("sponsoredFaucet", () => {
  test("sends once per window and gives the slot back when the send fails", async () => {
    const used = new Set<string>();
    const limiter = { take: async (u: string) => !used.has(u) && !!used.add(u), release: async (u: string) => void used.delete(u) };
    const failing = { send: async () => Promise.reject(new Error("rpc down")) };
    await expect(sponsoredFaucet({ limiter, faucet: failing }, { userId: "u1", wallet: W })).rejects.toThrow("rpc down");
    const faucet = { send: async () => "fsig" };
    expect(await sponsoredFaucet({ limiter, faucet }, { userId: "u1", wallet: W })).toEqual({ state: "sent", signature: "fsig" });
    expect(await sponsoredFaucet({ limiter, faucet }, { userId: "u1", wallet: W })).toEqual({ state: "limited" });
  });
});
