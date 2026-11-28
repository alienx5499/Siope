// Runs the demo flow once against a cluster (devnet by default). Needs `bun run setup:devnet` first.
import { arg, context } from "./lib/context";
import { demoFlow } from "./lib/flow";
import { loadSigner } from "@siope/adapters/solana/rpc";
import { $ } from "bun";
import { existsSync } from "node:fs";

const ctx = await context(arg("cluster", "devnet"));
const path = new URL("../.keys/e2e-worker.json", import.meta.url).pathname;
if (!existsSync(path)) await $`solana-keygen new --no-bip39-passphrase -s -o ${path}`.quiet();
await demoFlow(ctx, await loadSigner(path));
process.exit(0);
