// Names .keys/issuer.json as the issuer on every pool in deploy/<cluster>.json (buy_policy_for, cover for
// Pollar wallets), opens its tUSDC escrow account and tops it up with devnet SOL for policy rent.
// Needs the program build with set_issuer deployed. `--dry-run` prints the transactions and sends nothing.
//   bun run issuer:set --cluster devnet [--dry-run]
import { getTransferSolInstruction } from "@solana-program/system";
import { setIssuer } from "@siope/adapters/solana/admin";
import { arg, context, key, log } from "./lib/context";

/** About 0.012 SOL of rent per policy (policy, receipt, NFT mint, NFT account): 0.5 SOL is about 40 policies. */
const ISSUER_SOL = 500_000_000n;

const ctx = await context(arg("cluster", "devnet"));
if (!ctx.dep.pools || !ctx.dep.mint) throw new Error("Not set up yet: run `bun run setup:devnet`.");
const issuer = await key("issuer");
for (const [name, pool] of Object.entries(ctx.dep.pools)) {
  const sig = await setIssuer(ctx.conn, ctx.deployer, pool, ctx.dep.mint, issuer.address);
  log.info("issuer set", { pool: name, issuer: issuer.address, sig });
}
const { value: balance } = await ctx.conn.rpc.getBalance(issuer.address).send();
if (balance < ISSUER_SOL) {
  const amount = ISSUER_SOL - balance;
  const sig = await ctx.conn.send(ctx.deployer, [getTransferSolInstruction({ source: ctx.deployer, destination: issuer.address, amount })]);
  log.info("issuer topped up", { sol: Number(amount) / 1e9, sig });
}
process.exit(0);
