// Pushes each district's premium_bps (data/sflc/risk.json through the pricing rule) to both pools.
// Needs the program build with set_district_risk deployed. `--dry-run` (or `--dry`) prints the table and sends nothing.
//   bun run risk:push --cluster devnet [--dry-run]
import { RISKS_PER_TX, setDistrictRisks } from "@siope/adapters/solana/admin";
import { districtByCode } from "@siope/core/model/districts";
import { premiumBpsFor, PRICING, type DistrictRisk } from "@siope/core/model/risk";
import risk from "../data/sflc/risk.json";
import { arg, context, log } from "./lib/context";

// shortcut: a district that drops out of the 5-year window keeps its last rate; rerun with a sweep of on-chain rates if that matters.
const districts = risk.districts as DistrictRisk[];
const rates = districts.map((d) => ({ lgd: d.lgd, bps: premiumBpsFor(d.daysPerYear) }));
const POOLS = 2;
const txPerPool = Math.ceil(rates.length / RISKS_PER_TX);

if (process.argv.includes("--dry") || process.argv.includes("--dry-run")) {
  console.table(
    districts.map((d, i) => {
      const at = districtByCode(d.lgd);
      return { lgd: d.lgd, district: at?.name ?? "?", state: at?.state ?? "?", daysPerYear: d.daysPerYear, premiumBps: rates[i].bps };
    }),
  );
  log.info("[dry-run] district rates, nothing sent", {
    districts: rates.length,
    aboveFloor: rates.filter((r) => r.bps > PRICING.floorBps).length,
    transactions: `${txPerPool} per pool x ${POOLS} pools = ${txPerPool * POOLS}`,
  });
  process.exit(0);
}

const ctx = await context(arg("cluster", "devnet"));
if (!ctx.dep.pools) throw new Error("Not set up yet: run `bun run setup:devnet`.");
for (const [name, pool] of Object.entries(ctx.dep.pools)) {
  const sigs = await setDistrictRisks(ctx.conn, ctx.deployer, pool, rates);
  log.info("district rates set", { pool: name, transactions: sigs.length, last: sigs.at(-1) });
}
process.exit(0);
