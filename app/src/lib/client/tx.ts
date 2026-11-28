"use client";
// Sends instructions with the connected wallet: compute limit first, the wallet signs and sends.
import {
  appendTransactionMessageInstructions,
  createSolanaRpc,
  createTransactionMessage,
  getBase58Decoder,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signAndSendTransactionMessageWithSigners,
  type Instruction,
  type TransactionSendingSigner,
} from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { pollUntil } from "@siope/core/flows/concurrency";
import { CONFIRM_POLL, confirmedStatus } from "@siope/adapters/solana/confirm";

export const rpc = createSolanaRpc(process.env.NEXT_PUBLIC_SOLANA_RPC_URL ?? "https://api.devnet.solana.com");
const CU_LIMIT = 400_000;

export async function sendWithWallet(signer: TransactionSendingSigner, instructions: Instruction[]): Promise<string> {
  const { value: blockhash } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(signer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
    (m) => appendTransactionMessageInstructions([getSetComputeUnitLimitInstruction({ units: CU_LIMIT }), ...instructions], m),
  );
  const signature = await signAndSendTransactionMessageWithSigners(message);
  return getBase58Decoder().decode(signature);
}

/** Waits until devnet confirms `signature`, so the next page can read what it wrote. Throws if it failed. */
export async function confirmSignature(signature: string): Promise<void> {
  const ok = await pollUntil(async () => confirmedStatus(signature, (await rpc.getSignatureStatuses([signature as never]).send()).value[0]), CONFIRM_POLL);
  if (!ok) throw new Error(`Sent, but devnet has not confirmed ${signature} after a minute. Check it on Solana Explorer before trying again.`);
}

export const explorerTx = (sig: string) => `https://explorer.solana.com/tx/${sig}?cluster=devnet`;
export const explorerAddress = (a: string) => `https://explorer.solana.com/address/${a}?cluster=devnet`;

export async function tusdcBalance(owner: string, mint: string): Promise<bigint> {
  const r = await rpc.getTokenAccountsByOwner(owner as never, { mint: mint as never }, { encoding: "jsonParsed" }).send();
  return r.value.reduce((s, a) => s + BigInt((a.account.data as { parsed: { info: { tokenAmount: { amount: string } } } }).parsed.info.tokenAmount.amount), 0n);
}
