// Upgrades the deployed program in place with target/deploy/siope.so (upgrade authority .keys/deployer.json),
// then pushes each district's premium_bps to both pools (scripts/risk.ts) and names the issuer (scripts/issuer.ts).
// `--dry-run`: checks the build and the upgrade authority, prints the risk table and transaction count, sends nothing.
//   bun run program:upgrade [--dry-run]
import { readdirSync, statSync } from "node:fs";
import { $ } from "bun";
import { CLUSTERS } from "@siope/adapters/solana/rpc";
import { arg, context, log } from "./lib/context";

const ROOT = new URL("../", import.meta.url).pathname;
const SO = `${ROOT}target/deploy/siope.so`;
const SRC = `${ROOT}programs/siope/src`;
const KEY = `${ROOT}.keys/deployer.json`;
const cluster = arg("cluster", "devnet");
const url = (CLUSTERS[cluster] ?? CLUSTERS.devnet).rpc;
const ctx = await context(cluster);
const sol = (lamports: bigint | number) => `${(Number(lamports) / 1e9).toFixed(3)} SOL`;

// Refuse a stale or old build: the source must not be newer, and the binary must carry set_district_risk.
const built = statSync(SO).mtimeMs;
const stale = readdirSync(SRC, { recursive: true, withFileTypes: true }).find((f) => f.isFile() && statSync(`${f.parentPath}/${f.name}`).mtimeMs > built);
if (stale) throw new Error(`${stale.name} is newer than target/deploy/siope.so: run \`anchor build\` first.`);
const so = new Uint8Array(await Bun.file(SO).arrayBuffer());
for (const ix of ["SetDistrictRisk", "BuyPolicyFor"])
  if (!Buffer.from(so).includes(ix)) throw new Error(`target/deploy/siope.so has no ${ix}: run \`anchor build\`.`);

const show = (await $`solana program show ${ctx.dep.programId} --url ${url} --output json`.json()) as { authority: string; dataLen: number };
if (show.authority !== ctx.deployer.address) throw new Error(`upgrade authority is ${show.authority}, not the deployer ${ctx.deployer.address}`);
const { value: balance } = await ctx.conn.rpc.getBalance(ctx.deployer.address).send();
const buffer = await ctx.conn.rpc.getMinimumBalanceForRentExemption(BigInt(so.length + 45)).send();
log.info("program upgrade", {
  programId: ctx.dep.programId,
  sha256: new Bun.CryptoHasher("sha256").update(so).digest("hex"),
  bytes: so.length,
  deployedBytes: show.dataLen,
  extend: so.length > show.dataLen ? "yes, the CLI extends the program data account" : "no",
  bufferRent: `${sol(buffer)} (returned after the upgrade)`,
  deployerBalance: sol(balance),
});
// 0.5 SOL for fees and district rates, 0.5 SOL to top up the issuer (scripts/issuer.ts)
if (balance < buffer + 1_000_000_000n) throw new Error("deployer needs the buffer rent plus about 1 SOL for fees, district rates and the issuer");

if (ctx.dryRun) log.info("[dry-run] would run", { command: `solana program deploy target/deploy/siope.so --program-id ${ctx.dep.programId} --url ${url}` });
else await $`solana program deploy ${SO} --program-id ${ctx.dep.programId} --keypair ${KEY} --upgrade-authority ${KEY} --url ${url}`;

const dry = ctx.dryRun ? ["--dry-run"] : [];
await $`bun run ${ROOT}scripts/risk.ts --cluster ${cluster} ${dry}`;
await $`bun run ${ROOT}scripts/issuer.ts --cluster ${cluster} ${dry}`;
