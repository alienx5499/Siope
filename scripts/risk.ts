// Pushes each district's premium_bps (data/sflc/risk.json through the pricing rule) to both pools.
// Needs the program build with set_district_risk deployed. `--dry` prints the rates and sends nothing.
//   bun run risk:push --cluster devnet [--dry]
import { setDistrictRisks } from "@siope/adapters/solana/admin";
import { premiumBpsFor, PRICING, type DistrictRisk } from "@siope/core/model/risk";
import risk from "../data/sflc/risk.json";
import { arg, context, log } from "./lib/context";

// shortcut: a district that drops out of the 5-year window keeps its last rate; rerun with a sweep of on-chain rates if that matters.
const rates = (risk.districts as DistrictRisk[]).map((d) => ({ lgd: d.lgd, bps: premiumBpsFor(d.daysPerYear) }));
log.info("district rates", { districts: rates.length, aboveFloor: rates.filter((r) => r.bps > PRICING.floorBps).length, top: rates.slice(0, 5) });
if (process.argv.includes("--dry")) process.exit(0);

const ctx = await context(arg("cluster", "devnet"));
if (!ctx.dep.pools) throw new Error("Not set up yet: run `bun run setup:devnet`.");
for (const [name, pool] of Object.entries(ctx.dep.pools)) {
  const sigs = await setDistrictRisks(ctx.conn, ctx.deployer, pool, rates);
  log.info("district rates set", { pool: name, transactions: sigs.length, last: sigs.at(-1) });
}
process.exit(0);
