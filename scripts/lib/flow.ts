// The demo path end to end: faucet, buy demo cover (soulbound NFT), replay a real event, two attests, payout.
import { lamports, type Address, type KeyPairSigner } from "@solana/kit";
import { getTransferSolInstruction } from "@solana-program/system";
import { buyIx, faucetIx, newNonce } from "@siope/adapters/solana/actions";
import { ata } from "@siope/adapters/solana/addresses";
import { poolServices } from "@siope/adapters/solana/services";
import { LocalStore } from "@siope/adapters/store";
import { trackerFromEnv } from "@siope/adapters/tracker";
import { voiceFromEnv } from "@siope/adapters/voice";
import { attestRecord } from "@siope/core/flows/attest";
import { payEvent } from "@siope/core/flows/payout";
import snapshots from "../../fixtures/sflc/snapshots.json";
import type { Ctx } from "./context";
import { explorer, log } from "./context";

const ROOT = new URL("../../", import.meta.url).pathname;

export async function tokenBalance(ctx: Ctx, owner: Address): Promise<bigint> {
  const account = await ata(owner, ctx.dep.mint!);
  const r = await ctx.conn.rpc.getTokenAccountBalance(account).send().catch(() => null);
  return r ? BigInt(r.value.amount) : 0n;
}

export async function fundedWorker(ctx: Ctx, worker: KeyPairSigner): Promise<void> {
  const { value } = await ctx.conn.rpc.getBalance(worker.address).send();
  if (value >= 100_000_000n) return;
  await ctx.conn.send(ctx.deployer, [
    getTransferSolInstruction({ source: ctx.deployer, destination: worker.address, amount: lamports(200_000_000n) }),
  ]);
}

export async function demoFlow(ctx: Ctx, worker: KeyPairSigner, trackerId = "1511") {
  const { conn, dep } = ctx;
  const ref = { pool: dep.pools!.demo, mint: dep.mint! };
  await fundedWorker(ctx, worker);

  if ((await tokenBalance(ctx, worker.address)) < 1_000n * 1_000_000n) {
    const sig = await conn.send(worker, [await faucetIx(worker, ref.mint)]);
    log.info("faucet: 10,000 tUSDC", { tx: explorer(sig, ctx.cluster) });
  }

  // Kapurthala, Punjab (LGD 35, state 3): the district of tracker record 1511.
  const { instruction, policy } = await buyIx(worker, ref, { districtCode: 35, stateCode: 3, days: 7, dailyCover: 500_000_000n }, newNonce());
  const buySig = await conn.send(worker, [instruction]);
  log.info("bought demo cover + soulbound policy NFT", { policy, tx: explorer(buySig, ctx.cluster) });

  const { reader, writer } = poolServices(conn, ref.pool, ctx.attestors, ctx.deployer);
  const tracker = trackerFromEnv(snapshots, (m) => log.info(m));
  const now = Math.floor(Date.now() / 1000);
  const chainNow = Number((await conn.rpc.getBlockTime(await conn.rpc.getSlot().send()).send()) ?? now);
  const events = await attestRecord({ tracker, writer, log }, { trackerId, replay: true, now: chainNow });
  for (const e of events) log.info("REPLAY event confirmed by 2 of 2 attestors", { event: e.event, district: e.district, sigs: e.signatures.map((s) => explorer(s, ctx.cluster)) });

  const before = await tokenBalance(ctx, worker.address);
  const store = new LocalStore(`${ROOT}app/public/files`, "/files");
  const voice = voiceFromEnv();
  if (!voice) log.info("ELEVENLABS_API_KEY not set: voice note saved as its Hindi script text");
  const payouts = [];
  for (const e of events) {
    payouts.push(...(await payEvent({ reader, writer, voice, store, maxDaysPerEvent: 3, log }, { ...e, startTs: e.report.startTs, endTs: e.report.endTs })));
  }
  const after = await tokenBalance(ctx, worker.address);
  // Earlier demo policies of the same worker that still overlap the replay are paid too.
  const toWorker = payouts.filter((p) => p.holder === worker.address);
  const mine = toWorker.find((p) => p.policy === policy);
  const total = toWorker.reduce((sum, p) => sum + p.amount, 0n);
  if (!mine || after - before !== total) throw new Error(`payout check failed: ${before} -> ${after}, expected +${total}`);
  log.info("worker balance went up", { before: before.toString(), after: after.toString(), paidThisPolicy: mine.amount.toString(), paidAll: total.toString(), tx: explorer(mine.signature, ctx.cluster), voice: mine.voiceUrl });
  return { policy, payout: mine };
}
