// Shared setup for scripts: cluster, keys (gitignored .keys/), and deploy/<cluster>.json addresses.
import { existsSync } from "node:fs";
import { $ } from "bun";
import type { Address, KeyPairSigner } from "@solana/kit";
import { CLUSTERS, connect, loadSigner, type Connection } from "@siope/adapters/solana/rpc";
import { planningConnection } from "@siope/adapters/solana/plan";

export type Deployment = {
  cluster: string;
  programId: string;
  mint?: Address;
  pools?: { main: Address; demo: Address };
  poolIds?: { main: number; demo: number };
  tokenUri?: string;
  attestors?: [Address, Address];
  artSha256?: string;
};

export type Ctx = {
  cluster: string;
  /** `--dry-run`: reads from the cluster, prints transactions instead of sending, writes no files. */
  dryRun: boolean;
  conn: Connection;
  deployer: KeyPairSigner;
  attestors: [KeyPairSigner, KeyPairSigner];
  file: string;
  dep: Deployment;
  save(): Promise<void>;
};

const ROOT = new URL("../../", import.meta.url).pathname;

export function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
}

/** Creates a keypair file with the Solana CLI if missing; the key never leaves .keys/. */
export async function key(name: string): Promise<KeyPairSigner> {
  const path = `${ROOT}.keys/${name}.json`;
  if (!existsSync(path)) await $`solana-keygen new --no-bip39-passphrase -s -o ${path}`.quiet();
  return loadSigner(path);
}

export async function context(cluster: string): Promise<Ctx> {
  const dryRun = process.argv.includes("--dry-run");
  const live = connect(CLUSTERS[cluster] ?? CLUSTERS.devnet);
  const conn = dryRun ? planningConnection(live) : live;
  const file = `${ROOT}deploy/${cluster}.json`;
  const dep: Deployment = existsSync(file)
    ? await Bun.file(file).json()
    : { cluster, programId: "Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh" };
  const ctx: Ctx = {
    cluster,
    dryRun,
    conn,
    deployer: await key("deployer"),
    attestors: [await key("attestor-1"), await key("attestor-2")],
    file,
    dep,
    save: async () => {
      if (!dryRun) await Bun.write(file, `${JSON.stringify(dep, null, 2)}\n`);
    },
  };
  return ctx;
}

export const explorer = (sig: string, cluster: string) =>
  cluster === "devnet" ? `https://explorer.solana.com/tx/${sig}?cluster=devnet` : sig;

export const log = { info: (msg: string, data?: Record<string, unknown>) => console.log(msg, data ? JSON.stringify(data) : "") };
