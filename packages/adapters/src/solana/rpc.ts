// One RPC connection plus a send helper that sets the compute limit and confirms.
import {
  appendTransactionMessageInstructions,
  createKeyPairSignerFromBytes,
  createDefaultRpcTransport,
  createSolanaRpcFromTransport,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type KeyPairSigner,
  type TransactionSigner,
} from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { readFile } from "node:fs/promises";

/** buy_policy writes the policy NFT's metadata field by field (about 210k CU). */
export const CU_LIMIT = 400_000;
/** `send` puts the compute limit first, so the caller's instructions start at this index. */
export const FIRST_IX = 1;

export type Cluster = { rpc: string; ws?: string };

export const CLUSTERS: Record<string, Cluster> = {
  devnet: { rpc: "https://api.devnet.solana.com", ws: "wss://api.devnet.solana.com" },
  local: { rpc: "http://127.0.0.1:8899", ws: "ws://127.0.0.1:8900" },
};

export function clusterFromEnv(): Cluster {
  const name = process.env.SOLANA_CLUSTER ?? "devnet";
  const base = CLUSTERS[name] ?? CLUSTERS.devnet;
  return { rpc: process.env.SOLANA_RPC_URL ?? base.rpc, ws: process.env.SOLANA_WS_URL ?? base.ws };
}

export type Connection = ReturnType<typeof connect>;

/** Public devnet RPC rate-limits bursts (HTTP 429): retry with backoff instead of failing the flow. */
function retryingTransport(url: string) {
  const base = createDefaultRpcTransport({ url });
  return (async (req: Parameters<typeof base>[0]) => {
    for (let attempt = 0; ; attempt++) {
      try {
        return await base(req);
      } catch (e) {
        const limited = (e as { context?: { statusCode?: number } }).context?.statusCode === 429;
        if (!limited || attempt >= 6) throw e;
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt));
      }
    }
  }) as typeof base;
}

export function connect(cluster: Cluster) {
  const rpc = createSolanaRpcFromTransport(retryingTransport(cluster.rpc));

  // Confirms by polling signature status: public devnet websockets drop often under load.
  async function confirm(signature: string): Promise<void> {
    for (let i = 0; i < 60; i++) {
      const { value } = await rpc.getSignatureStatuses([signature as never]).send();
      const st = value[0];
      if (st?.err) throw new Error(`transaction ${signature} failed: ${JSON.stringify(st.err, (_k, v) => (typeof v === "bigint" ? v.toString() : v))}`);
      if (st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized") return;
      await new Promise((r) => setTimeout(r, 1000));
    }
    throw new Error(`transaction ${signature} not confirmed after 60 s`);
  }

  async function send(payer: TransactionSigner, instructions: Instruction[]): Promise<string> {
    const { value: blockhash } = await rpc.getLatestBlockhash().send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(payer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstructions([getSetComputeUnitLimitInstruction({ units: CU_LIMIT }), ...instructions], m),
    );
    const tx = await signTransactionMessageWithSigners(message);
    const signature = getSignatureFromTransaction(tx);
    await rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: "base64", preflightCommitment: "confirmed" }).send();
    await confirm(signature);
    return signature;
  }

  return { rpc, send };
}

/** Loads a Solana CLI keypair file (JSON array of 64 bytes). Never logs the bytes. */
export async function loadSigner(path: string): Promise<KeyPairSigner> {
  const bytes = new Uint8Array(JSON.parse(await readFile(path, "utf8")));
  return createKeyPairSignerFromBytes(bytes);
}

/** Keypair from an env var holding the JSON array (for hosted attestors), else from a file. */
export async function signerFromEnv(envName: string, fallbackPath: string): Promise<KeyPairSigner> {
  const raw = process.env[envName];
  if (raw) return createKeyPairSignerFromBytes(new Uint8Array(JSON.parse(raw)));
  return loadSigner(fallbackPath);
}
