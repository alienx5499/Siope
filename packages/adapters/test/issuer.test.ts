// ChainIssuer against the real program in LiteSVM: a refused order is told apart from a transport
// failure, and the payment goes back through refund_premium exactly once.
import { existsSync } from "node:fs";
import { expect, test } from "bun:test";
import { generateKeyPairSigner, getSolanaErrorFromJsonRpcError, lamports, type Address } from "@solana/kit";
import { getCreateAssociatedTokenIdempotentInstructionAsync, getTokenDecoder, getTransferCheckedInstruction } from "@solana-program/token";
import { LiteSVM } from "litesvm";
import { SIOPE_PROGRAM_ADDRESS } from "@siope/client";
import { issueSponsoredCover } from "@siope/core/flows/sponsored";
import { referenceOf } from "@siope/core/model/sponsored";
import { depositIx } from "../src/solana/actions";
import { ata, poolPda } from "../src/solana/addresses";
import { createTestMint, initPool, setIssuer } from "../src/solana/admin";
import { ChainIssuer } from "../src/solana/issuer";
import { svmConnection } from "./svm";

const SO = new URL("../../../target/deploy/siope.so", import.meta.url).pathname;
const U = 1_000_000n;

async function world() {
  const svm = new LiteSVM();
  svm.addProgramFromFile(SIOPE_PROGRAM_ADDRESS, SO);
  const conn = svmConnection(svm);
  const [deployer, issuerKey, worker] = await Promise.all([generateKeyPairSigner(), generateKeyPairSigner(), generateKeyPairSigner()]);
  for (const k of [deployer, issuerKey, worker]) svm.airdrop(k.address, lamports(10_000_000_000n));
  const mint = await createTestMint(conn, deployer);
  const pool = await poolPda(deployer.address, 0);
  const terms = { premiumBps: 200, maxExposureBps: 8_000, maxDaysPerEvent: 3, waitingSecs: 0n, claimGraceSecs: 60n, demo: true };
  await initPool(conn, deployer, mint, { id: 0, terms, attestors: [issuerKey.address, worker.address], uriBase: "https://siope.test" });
  await conn.send(deployer, [await depositIx(deployer, { pool, mint }, 1_000n * U)]);
  await setIssuer(conn, deployer, pool, mint, issuerKey.address);
  const issuer = new ChainIssuer(conn, pool, mint, issuerKey);
  const balance = async (owner: Address) => {
    const acc = svm.getAccount(await ata(owner, mint));
    return acc.exists ? getTokenDecoder().decode(acc.data).amount : 0n;
  };
  // The worker pays the issuer from its own tUSDC, as a Pollar wallet would.
  const pay = async (amount: bigint) => {
    await conn.send(deployer, [
      getTransferCheckedInstruction({ source: await ata(deployer.address, mint), mint, destination: await ata(issuerKey.address, mint), authority: deployer, amount, decimals: 6 }),
    ]);
  };
  await conn.send(worker, [await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: worker, owner: worker.address, mint })]);
  return { issuer, worker: worker.address, balance, pay, issuerAddress: issuerKey.address };
}

const order = (holder: string, reference: Uint8Array, days: number, daily: bigint, paid: bigint) => ({ holder, districtCode: 208, stateCode: 10, days, dailyCover: daily, reference, paid });

test.skipIf(!existsSync(SO))("litesvm: a fillable order is issued and its receipt names the policy", async () => {
  const w = await world();
  await w.pay(10n * U);
  const ref = await referenceOf("sig-ok");
  // 10 days x 50 tUSDC = 500 cover at 200 bps = 10
  const r = await w.issuer.buyFor(order(w.worker, ref, 10, 50n * U, 10n * U));
  expect(r.state).toBe("issued");
  expect(await w.issuer.receipt(ref)).toEqual({ holder: w.worker, policy: r.state === "issued" ? r.policy : "", refunded: false });
});

test.skipIf(!existsSync(SO))("litesvm: an order over the exposure cap is refused, not thrown, and refunded once", async () => {
  const w = await world();
  await w.pay(73n * U);
  const ref = await referenceOf("sig-cap");
  // 365 days x 10 tUSDC = 3,650 cover against 800 of headroom
  expect(await w.issuer.buyFor(order(w.worker, ref, 365, 10n * U, 73n * U))).toEqual({ state: "refused", reason: "The pool cannot take this much cover right now." });
  expect(await w.issuer.receipt(ref)).toBeNull();

  await w.issuer.refund({ holder: w.worker, reference: ref, amount: 73n * U });
  expect(await w.balance(w.worker)).toBe(73n * U);
  expect(await w.issuer.receipt(ref)).toEqual({ holder: w.worker, policy: null, refunded: true });
  await expect(w.issuer.refund({ holder: w.worker, reference: ref, amount: 73n * U })).rejects.toThrow();
  expect(await w.balance(w.worker)).toBe(73n * U);
});

test.skipIf(!existsSync(SO))("litesvm: the whole sponsored flow refunds a payment the program refuses", async () => {
  const w = await world();
  await w.pay(73n * U);
  const signature = "sig-flow";
  const transfers = {
    tokenTransfer: async () => ({
      ok: true,
      pre: [{ owner: w.worker, mint: w.issuer.mint, amount: 73n * U }, { owner: w.issuerAddress, mint: w.issuer.mint, amount: 0n }],
      post: [{ owner: w.worker, mint: w.issuer.mint, amount: 0n }, { owner: w.issuerAddress, mint: w.issuer.mint, amount: 73n * U }],
    }),
  };
  const req = { holder: w.worker, districtCode: 208, stateCode: 10, days: 365, dailyCover: 10n * U, signature };
  const r = await issueSponsoredCover({ transfers, issuer: w.issuer }, req);
  expect(r).toEqual({ state: "refunded", reason: "The pool cannot take this much cover right now.", signature: "ok" });
  expect(await w.balance(w.worker)).toBe(73n * U);
  expect(await issueSponsoredCover({ transfers, issuer: w.issuer }, req)).toEqual({ state: "refunded", reason: "That payment was refunded." });
});

test("refusalReason: only an order-level program error on our instruction counts as a refusal", async () => {
  const { refusalReason } = await import("../src/solana/refusal");
  const rpcError = (index: number, code: number) =>
    getSolanaErrorFromJsonRpcError({ code: -32002, message: "Transaction simulation failed", data: { err: { InstructionError: [index, { Custom: code }] } } });
  expect(refusalReason(rpcError(1, 6005), 1)).toBe("The pool cannot take this much cover right now.");
  expect(refusalReason(rpcError(0, 6005), 1)).toBeNull(); // another instruction failed
  expect(refusalReason(rpcError(1, 6020), 1)).toBeNull(); // NotIssuer: a setup fault, not the worker's order
  expect(refusalReason(new Error("fetch failed"), 1)).toBeNull();
});
