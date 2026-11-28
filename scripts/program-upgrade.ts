// Upgrades the deployed program in place with target/deploy/siope.so (upgrade authority .keys/deployer.json),
// then pushes each district's premium_bps to both pools (scripts/risk.ts) and names the issuer (scripts/issuer.ts).
// Before deploying, in both modes: every account on chain must decode with the new layouts, and the
// LiteSVM rehearsal (programs/siope/tests/upgrade.rs) must pass against the binary dumped from the cluster.
// `--dry-run`: runs those checks, the build and authority checks, prints the risk table and transaction count, sends nothing.
//   bun run program:upgrade [--dry-run]
import { readdirSync, statSync } from "node:fs";
import { $ } from "bun";
import { CLUSTERS } from "@siope/adapters/solana/rpc";
import { arg, context, log } from "./lib/context";
import { liveLayouts } from "./lib/layout";
import { getDistrictRiskSize } from "@siope/client";
import risk from "../data/sflc/risk.json";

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
for (const ix of ["SetDistrictRisk", "BuyPolicyFor", "RefundPremium"])
  if (!Buffer.from(so).includes(ix)) throw new Error(`target/deploy/siope.so has no ${ix}: run \`anchor build\`.`);

const show = (await $`solana program show ${ctx.dep.programId} --url ${url} --output json`.json()) as { authority: string; dataLen: number };
if (show.authority !== ctx.deployer.address) throw new Error(`upgrade authority is ${show.authority}, not the deployer ${ctx.deployer.address}`);

// Old state must survive: decode every live account with the new layouts, then rehearse the upgrade
// in LiteSVM on the exact bytes deployed today (a read: `solana program dump` sends nothing).
const layouts = await liveLayouts(ctx.conn, ctx.dep.programId as never);
log.info("live accounts decoded with the new layouts", layouts.counts);
if (layouts.failures.length) throw new Error(`accounts the new build cannot read:\n${layouts.failures.join("\n")}`);
await $`solana program dump ${ctx.dep.programId} ${ROOT}target/deploy/siope-devnet.so --url ${url}`.quiet();
const rehearsal = await $`cargo test -p siope --test upgrade -- --nocapture`.cwd(ROOT).quiet().nothrow();
const out = `${rehearsal.stdout}${rehearsal.stderr}`;
if (rehearsal.exitCode !== 0 || out.includes("skipped") || !out.includes("1 passed")) throw new Error(`upgrade rehearsal failed:\n${out.slice(-2000)}`);
log.info("upgrade rehearsal passed", { test: "programs/siope/tests/upgrade.rs", oldBinary: "target/deploy/siope-devnet.so" });
const { value: balance } = await ctx.conn.rpc.getBalance(ctx.deployer.address).send();
const rent = (bytes: number) => ctx.conn.rpc.getMinimumBalanceForRentExemption(BigInt(bytes)).send();
// Program data = 45-byte header + binary; the buffer needs the same while the upgrade runs.
const [buffer, oldData, riskRent] = await Promise.all([rent(so.length + 45), rent(show.dataLen + 45), rent(getDistrictRiskSize())]);
const extendRent = buffer > oldData ? buffer - oldData : 0n;
const pools = Object.keys(ctx.dep.pools ?? {}).length;
const ratesRent = riskRent * BigInt(risk.districts.length * pools);
// kept for good: the larger program data account, one DistrictRisk per district and pool, about 0.05 SOL
// of fees (buffer writes, 58 rate transactions, issuer accounts); moved: 0.5 SOL to the issuer.
const spent = extendRent + ratesRent + 50_000_000n;
const need = buffer + spent + 500_000_000n;
log.info("program upgrade", {
  programId: ctx.dep.programId,
  sha256: new Bun.CryptoHasher("sha256").update(so).digest("hex"),
  bytes: so.length,
  deployedBytes: show.dataLen,
  extend: so.length > show.dataLen ? "yes, the CLI extends the program data account" : "no",
  bufferRent: `${sol(buffer)} (returned after the upgrade)`,
  extendRent: sol(extendRent),
  districtRatesRent: `${sol(ratesRent)} (${risk.districts.length} districts x ${pools} pools)`,
  spentForGood: sol(spent),
  issuerTopUp: "up to 0.5 SOL",
  peakNeed: sol(need),
  deployerBalance: sol(balance),
  deployerAfter: `about ${sol(balance - spent - 500_000_000n)}`,
});
if (balance < need) throw new Error(`deployer has ${sol(balance)}, needs ${sol(need)}`);

if (ctx.dryRun) log.info("[dry-run] would run", { command: `solana program deploy target/deploy/siope.so --program-id ${ctx.dep.programId} --url ${url}` });
else await $`solana program deploy ${SO} --program-id ${ctx.dep.programId} --keypair ${KEY} --upgrade-authority ${KEY} --url ${url}`;

const dry = ctx.dryRun ? ["--dry-run"] : [];
await $`bun run ${ROOT}scripts/risk.ts --cluster ${cluster} ${dry}`;
await $`bun run ${ROOT}scripts/issuer.ts --cluster ${cluster} ${dry}`;
