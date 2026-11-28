import { describe, expect, test } from "bun:test";
import { MemoryLimiter } from "../src/limiter";
import { PollarAuth } from "../src/pollar";

const SOL = "9hFPexgXKBoJJJkjHrsaveg15VnyRTThoNyLTSGGJGoY";
const STELLAR = "GDEQYXQSBKZPTFZABG6OTRF6UL2GGXGTKXBKLP2RSVXP54J2EM2BZINO";

function fakeApi(verify: { status: number; content?: unknown }, users: unknown[] = []) {
  const calls: { url: string; key: string | null }[] = [];
  const fn = (async (url: string, init?: RequestInit) => {
    calls.push({ url, key: new Headers(init?.headers).get("x-pollar-api-key") });
    const body = url.includes("/tokens/verify") ? { content: verify.content } : { content: { items: users } };
    return new Response(JSON.stringify(body), { status: url.includes("/tokens/verify") ? verify.status : 200 });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

describe("PollarAuth", () => {
  test("a verified token with a Solana wallet becomes a session for that wallet", async () => {
    const api = fakeApi({ status: 200, content: { userId: "u1", network: "testnet", wallet: { type: "internal", address: SOL } } });
    const s = await new PollarAuth("sec_test", api.fn).verify("tok");
    expect(s).toMatchObject({ wallet: SOL, pollar: "u1" });
    expect(api.calls[0]!.key).toBe("sec_test");
  });
  test("a Stellar wallet in the token is swapped for the user's Solana wallet", async () => {
    const api = fakeApi({ status: 200, content: { userId: "u1", network: "testnet", wallet: { type: "internal", address: STELLAR } } }, [
      { id: "u1", wallets: [{ network: "STELLAR", public_key: STELLAR }, { network: "SOLANA", public_key: SOL }] },
    ]);
    expect((await new PollarAuth("k", api.fn).verify("tok")).wallet).toBe(SOL);
  });
  test("invalid tokens, mainnet tokens and users without a Solana wallet are refused", async () => {
    await expect(new PollarAuth("k", fakeApi({ status: 401 }).fn).verify("bad")).rejects.toThrow("invalid or expired");
    const main = fakeApi({ status: 200, content: { userId: "u1", network: "mainnet", wallet: { type: "internal", address: SOL } } });
    await expect(new PollarAuth("k", main.fn).verify("tok")).rejects.toThrow("devnet");
    const none = fakeApi({ status: 200, content: { userId: "u1", network: "testnet", wallet: null } }, [{ id: "u1", wallets: [] }]);
    await expect(new PollarAuth("k", none.fn).verify("tok")).rejects.toThrow("no Solana wallet");
  });
});

test("memory limiter: one send per user and per wallet per 24 h", async () => {
  let now = 0;
  const l = new MemoryLimiter(() => now);
  expect(await l.take("u1", "w1")).toBe(true);
  expect(await l.take("u1", "w2")).toBe(false);
  expect(await l.take("u2", "w1")).toBe(false);
  await l.release("u1", "w1");
  expect(await l.take("u2", "w1")).toBe(true);
  now = 86_400_000;
  expect(await l.take("u2", "w1")).toBe(true);
});
