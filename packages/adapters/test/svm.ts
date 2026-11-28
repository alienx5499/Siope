// A Connection over LiteSVM for adapter tests: real programs, no network. Failed transactions throw
// the same preflight error @solana/kit raises for a real node, so error handling is tested as deployed.
import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getBase64Decoder,
  getSolanaErrorFromJsonRpcError,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
} from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import { FailedTransactionMetadata, type LiteSVM } from "litesvm";
import { CU_LIMIT, type Connection } from "../src/solana/rpc";

function preflightError(r: FailedTransactionMetadata): Error {
  // litesvm does not export its error classes; an instruction error has `index`, a custom one `code`.
  const e = r.err() as { index?: number; err?: () => { code?: number } };
  const code = e.index === undefined ? undefined : e.err?.().code;
  const err = code === undefined ? r.toString() : { InstructionError: [e.index, { Custom: code }] };
  return getSolanaErrorFromJsonRpcError({ code: -32002, message: "Transaction simulation failed", data: { err, logs: r.meta().logs() } });
}

export function svmConnection(svm: LiteSVM): Connection {
  const b64 = getBase64Decoder();
  const rpc = {
    getMinimumBalanceForRentExemption: (n: bigint) => ({ send: async () => svm.minimumBalanceForRentExemption(n) }),
    getAccountInfo: (a: Address) => ({
      send: async () => {
        const acc = svm.getAccount(a);
        const value = acc.exists
          ? { data: [b64.decode(acc.data), "base64"], executable: acc.executable, lamports: acc.lamports, owner: acc.programAddress, space: BigInt(acc.data.length) }
          : null;
        return { context: { slot: 0n }, value };
      },
    }),
  };
  // Same shape as rpc.ts `send`: compute limit first, then the caller's instructions.
  async function send(signer: KeyPairSigner, ixs: Instruction[]) {
    const msg = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayerSigner(signer, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: svm.latestBlockhash(), lastValidBlockHeight: 0n }, m),
      (m) => appendTransactionMessageInstructions([getSetComputeUnitLimitInstruction({ units: CU_LIMIT }), ...ixs], m),
    );
    const r = svm.sendTransaction(await signTransactionMessageWithSigners(msg));
    svm.expireBlockhash();
    if (r instanceof FailedTransactionMetadata) throw preflightError(r);
    return "ok";
  }
  return { rpc, send } as unknown as Connection;
}
