// Localnet end to end on Surfpool: deploy, setup, demo flow, then a time-travel check of the waiting period.
import { $, spawn } from "bun";
import { existsSync } from "node:fs";
import { loadSigner } from "@siope/adapters/solana/rpc";
import { context, log } from "./lib/context";
import { demoFlow } from "./lib/flow";
import { waitingPeriodCheck } from "./lib/timetravel";
import { loadProgram } from "./lib/surfnet";
import type { Address } from "@solana/kit";

const ROOT = new URL("../", import.meta.url).pathname;
const RPC = "http://127.0.0.1:8899";
const deployer = `${ROOT}.keys/deployer.json`;

const busy = await fetch(RPC, { method: "POST", body: "{}" }).then(() => true, () => false);
if (busy) throw new Error("port 8899 is in use: stop the other validator or surfpool first");

const surfpool = spawn(["surfpool", "start", "--no-tui", "--no-deploy", "-y", "--slot-time", "50", "-a", (await $`solana-keygen pubkey ${deployer}`.text()).trim()], {
  cwd: ROOT,
  stdout: "ignore",
  stderr: "ignore",
});

try {
  for (let i = 0; i < 60; i++) {
    const ok = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: '{"jsonrpc":"2.0","id":1,"method":"getHealth"}' }).then((r) => r.ok, () => false);
    if (ok) break;
    await Bun.sleep(500);
  }
  log.info("surfpool up", { version: (await $`surfpool --version`.text()).trim() });
  const so = new Uint8Array(await Bun.file(`${ROOT}target/deploy/siope.so`).arrayBuffer());
  const authority = (await $`solana-keygen pubkey ${deployer}`.text()).trim() as Address;
  await loadProgram(RPC, "Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh" as Address, so, authority);
  log.info("program loaded into surfpool from target/deploy/siope.so");
  await $`rm -f ${ROOT}deploy/local.json`;
  await $`bun run ${ROOT}scripts/setup.ts --cluster local`;

  const ctx = await context("local");
  const path = `${ROOT}.keys/e2e-worker.json`;
  if (!existsSync(path)) await $`solana-keygen new --no-bip39-passphrase -s -o ${path}`.quiet();
  const worker = await loadSigner(path);
  await demoFlow(ctx, worker);
  await waitingPeriodCheck(ctx, worker, RPC);
  log.info("e2e:local passed");
} finally {
  surfpool.kill();
}
process.exit(0);
