import { describe, expect, test } from "bun:test";
import { issueSponsoredCover, sponsoredFaucet } from "../src/flows/sponsored";
import type { CoverIssuer, IssueOrder } from "../src/flows/interfaces";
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
  const receipts = new Map<string, { policy: string; holder: string }>();
  const bought: IssueOrder[] = [];
  const issuer: CoverIssuer = {
    address: I,
    mint: M,
    premium: async () => premium,
    receipt: async (r) => receipts.get(r.join()) ?? null,
    buyFor: async (o) => (bought.push(o), receipts.set(o.reference.join(), { policy: "pol1", holder: o.holder }), { policy: "pol1", signature: "buy1" }),
  };
  return { issuer, bought, receipts };
}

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
  test("wrong amount, someone else's payment or a used reference is rejected", async () => {
    const { issuer, bought } = fakeIssuer();
    const wrong = await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(29n) }, issuer }, req);
    expect(wrong.state).toBe("rejected");
    const other = await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, { ...req, holder: "mallory" });
    expect(other.state).toBe("rejected");
    await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, req);
    const reused = await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, { ...req, holder: "mallory" });
    expect(reused).toEqual({ state: "rejected", reason: "That payment already bought another policy." });
    expect(bought).toHaveLength(1);
  });
  test("a lost race resolves to the receipt the other request wrote", async () => {
    const { issuer, receipts } = fakeIssuer();
    issuer.buyFor = async (o) => (receipts.set(o.reference.join(), { policy: "pol1", holder: W }), Promise.reject(new Error("already in use")));
    expect(await issueSponsoredCover({ transfers: { tokenTransfer: async () => transfer(30n) }, issuer }, req)).toEqual({ state: "issued", policy: "pol1" });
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
