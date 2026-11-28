// Idempotent setup on a cluster: fund attestors, create tUSDC, open the main and demo pools, seed liquidity.
import { lamports, type Address } from "@solana/kit";
import { getTransferSolInstruction } from "@solana-program/system";
import { fetchMaybePool } from "@siope/client";
import { poolPda } from "@siope/adapters/solana/addresses";
import { createTestMint, initPool, setDisplay } from "@siope/adapters/solana/admin";
import { depositIx } from "@siope/adapters/solana/actions";
import { DAY } from "@siope/core/model/cover";
import { arg, context, log } from "./lib/context";
import { artHash } from "./lib/art";

const ctx = await context(arg("cluster", "devnet"));
const { conn, deployer, attestors, dep } = ctx;
const uriBase = process.env.APP_URL ?? "https://siope.vercel.app";
const LIQUIDITY = 2_000_000n * 1_000_000n;

for (const a of attestors) {
  const { value } = await conn.rpc.getBalance(a.address).send();
  if (value < 200_000_000n) {
    await conn.send(deployer, [getTransferSolInstruction({ source: deployer, destination: a.address, amount: lamports(500_000_000n) })]);
    log.info("funded attestor", { attestor: a.address });
  }
}
dep.attestors = [attestors[0].address, attestors[1].address];

if (!dep.mint) {
  dep.mint = await createTestMint(conn, deployer);
  log.info("created tUSDC mint (supply fixed, authority revoked)", { mint: dep.mint });
  await ctx.save();
}

const base = { premiumBps: 200, maxExposureBps: 8_000, maxDaysPerEvent: 3, claimGraceSecs: BigInt(7 * DAY) };
const pools = [
  { name: "main", id: 0, terms: { ...base, waitingSecs: BigInt(3 * DAY), demo: false } },
  { name: "demo", id: 1, terms: { ...base, waitingSecs: 0n, claimGraceSecs: 60n, demo: true } },
] as const;

const addresses: Record<string, Address> = {};
const art = await artHash();
for (const p of pools) {
  const pool = await poolPda(deployer.address, p.id);
  addresses[p.name] = pool;
  if (!(await fetchMaybePool(conn.rpc, pool)).exists) {
    await initPool(conn, deployer, dep.mint, { id: p.id, terms: p.terms, attestors: dep.attestors, uriBase });
    await conn.send(deployer, [await depositIx(deployer, { pool, mint: dep.mint }, LIQUIDITY)]);
    log.info(`opened ${p.name} pool with liquidity`, { pool, liquidity: "2,000,000 tUSDC" });
  }
  await setDisplay(conn, deployer, pool, uriBase, art.bytes);
}
dep.pools = { main: addresses.main, demo: addresses.demo };
dep.artSha256 = art.hex;
await ctx.save();
// The app reads the devnet addresses at build time.
if (ctx.cluster === "devnet") await Bun.write(new URL("../app/src/deployment.json", import.meta.url).pathname, `${JSON.stringify(dep, null, 2)}\n`);
log.info("setup done", { file: ctx.file });
