// Localnet only: a synthetic event inside the waiting period must not pay; after time travel, one inside the window does.
import type { KeyPairSigner } from "@solana/kit";
import { buyIx, newNonce } from "@siope/adapters/solana/actions";
import { poolServices } from "@siope/adapters/solana/services";
import { DAY } from "@siope/core/model/cover";
import type { EventReport } from "@siope/core/flows/interfaces";
import type { Ctx } from "./context";
import { log } from "./context";
import { tokenBalance } from "./flow";
import { timeTravel } from "./surfnet";

const OUTSIDE_COVER_WINDOW = 6014;

/** True when a failed send carries this custom program error code. */
function isProgramError(e: unknown, code: number): boolean {
  const seen = new Set<unknown>();
  const walk = (x: unknown): boolean => {
    if (!x || typeof x !== "object" || seen.has(x)) return false;
    seen.add(x);
    const o = x as Record<string, unknown>;
    if (o.code === code || o.Custom === code) return true;
    return Object.values(o).some(walk) || walk((x as { cause?: unknown }).cause);
  };
  return walk(e) || String(e).includes(`0x${code.toString(16)}`);
}

async function chainTime(ctx: Ctx): Promise<number> {
  return Number(await ctx.conn.rpc.getBlockTime(await ctx.conn.rpc.getSlot().send()).send());
}

const synthetic = (district: number, start: number): EventReport => ({
  districtCode: district,
  startTs: start,
  endTs: start + 6 * 3600,
  evidenceHash: new Uint8Array(32).fill(1),
  sourceUrlHash: new Uint8Array(32).fill(2),
  replay: false,
});

export async function waitingPeriodCheck(ctx: Ctx, worker: KeyPairSigner, rpc: string): Promise<void> {
  const ref = { pool: ctx.dep.pools!.main, mint: ctx.dep.mint! };
  const { instruction, policy } = await buyIx(worker, ref, { districtCode: 208, stateCode: 10, days: 10, dailyCover: 100_000_000n }, newNonce());
  await ctx.conn.send(worker, [instruction]);
  const { reader, writer } = poolServices(ctx.conn, ref.pool, ctx.attestors, ctx.deployer);
  const p = (await reader.policy(policy as never))!;

  const early = synthetic(208, (await chainTime(ctx)) + 3600);
  for (const i of [0, 1]) await writer.attest(i, early);
  const ev1 = (await reader.events()).find((e) => e.startTs === early.startTs)!;
  const err = await writer.claim(p, ev1.address).then(() => null, (e: unknown) => e);
  if (!err) throw new Error("claim inside the waiting period was paid");
  if (!isProgramError(err, OUTSIDE_COVER_WINDOW)) throw err;
  log.info("waiting period holds: an event 1 h after purchase is not paid (OutsideCoverWindow)");

  await timeTravel(rpc, (await chainTime(ctx)) + 4 * DAY);
  const inside = synthetic(208, (await chainTime(ctx)) + 600);
  for (const i of [0, 1]) await writer.attest(i, inside);
  const ev2 = (await reader.events()).find((e) => e.startTs === inside.startTs)!;
  const before = await tokenBalance(ctx, worker.address);
  await writer.claim(p, ev2.address);
  const paid = (await tokenBalance(ctx, worker.address)) - before;
  if (paid !== 100_000_000n) throw new Error(`expected 100 tUSDC after time travel, got ${paid}`);
  log.info("after 4 days of time travel the same district pays", { paid: "100 tUSDC" });
}
