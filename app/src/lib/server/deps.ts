// Server wiring: connects adapters to the flows. Nothing in the UI imports adapters directly.
import "server-only";
import { join } from "node:path";
import type { Address, KeyPairSigner } from "@solana/kit";
import { clusterFromEnv, connect, signerFromEnv } from "@siope/adapters/solana/rpc";
import { ChainReader } from "@siope/adapters/solana/reader";
import { poolServices } from "@siope/adapters/solana/services";
import { UnsignedTxBuilder } from "@siope/adapters/solana/txbuilder";
import { recordsFromEnv } from "@siope/adapters/records";
import { storeFromEnv } from "@siope/adapters/store";
import { trackerFromEnv } from "@siope/adapters/tracker";
import { voiceFromEnv } from "@siope/adapters/voice";
import snapshots from "../../../../fixtures/sflc/snapshots.json";
import deployment from "../../deployment.json";

type Deployment = { programId: string; mint?: Address; pools?: { main: Address; demo: Address }; artSha256?: string; artUrl?: string; artStore?: string; artType?: string };
export const DEP = deployment as unknown as Deployment;
export const SNAPSHOTS = snapshots as Record<string, string>;
// process.cwd() is app/ under next dev, build and start.
export const KEYS = join(process.cwd(), "..", ".keys");
const PUBLIC_FILES = join(process.cwd(), "public", "files");

export function deployed(): Required<Pick<Deployment, "mint" | "pools">> & Deployment {
  if (!DEP.mint || !DEP.pools) throw new Error("Not set up yet: run `bun run setup:devnet`.");
  return DEP as Required<Pick<Deployment, "mint" | "pools">> & Deployment;
}

let cached: ReturnType<typeof build> | null = null;

function build() {
  const conn = connect(clusterFromEnv());
  const d = deployed();
  const readers = { main: new ChainReader(conn, d.pools.main), demo: new ChainReader(conn, d.pools.demo) };
  let signers: Promise<{ attestors: [KeyPairSigner, KeyPairSigner]; cranker: KeyPairSigner }> | null = null;
  const loadSigners = () =>
    (signers ??= Promise.all([
      signerFromEnv("ATTESTOR_1_KEYPAIR", join(KEYS, "attestor-1.json")),
      signerFromEnv("ATTESTOR_2_KEYPAIR", join(KEYS, "attestor-2.json")),
      signerFromEnv("CRANKER_KEYPAIR", join(KEYS, "deployer.json")),
    ]).then(([a, b, cranker]) => ({ attestors: [a, b] as [KeyPairSigner, KeyPairSigner], cranker })));
  return {
    conn,
    readers,
    tx: new UnsignedTxBuilder(conn, { pool: d.pools.demo, mint: d.mint }),
    tracker: trackerFromEnv(SNAPSHOTS, (m) => console.info(m)),
    voice: voiceFromEnv(),
    // Voice notes are personal: private bucket, read through short-lived signed URLs.
    store: storeFromEnv("voice-notes", PUBLIC_FILES, "/files", true),
    records: recordsFromEnv(),
    cards: storeFromEnv("policy-cards", join(PUBLIC_FILES, "cards"), "/files/cards"),
    // Public bucket: the exact snapshot text each live attest hashed, so anyone can re-hash it.
    evidence: storeFromEnv("evidence", join(PUBLIC_FILES, "evidence"), "/files/evidence"),
    async writer(pool: "main" | "demo") {
      const s = await loadSigners();
      return poolServices(conn, d.pools[pool], s.attestors, s.cranker).writer;
    },
  };
}

export function deps() {
  return (cached ??= build());
}

export const features = {
  firecrawl: Boolean(process.env.FIRECRAWL_API_KEY),
  elevenlabs: Boolean(process.env.ELEVENLABS_API_KEY),
  agentId: process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID ?? "",
  supabase: Boolean(process.env.SUPABASE_URL),
};
