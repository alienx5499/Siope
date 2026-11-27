// Unsigned buy transactions for the voice assistant: the wallet owner signs, never the server.
import {
  appendTransactionMessageInstructions,
  compileTransaction,
  createNoopSigner,
  createTransactionMessage,
  getBase64EncodedWireTransaction,
  pipe,
  setTransactionMessageFeePayer,
  setTransactionMessageLifetimeUsingBlockhash,
  type Address,
} from "@solana/kit";
import { getSetComputeUnitLimitInstruction } from "@solana-program/compute-budget";
import type { BuyRequest, TxBuilder } from "@siope/core/flows/interfaces";
import { buyIx, newNonce, type PoolRef } from "./actions";
import { CU_LIMIT, type Connection } from "./rpc";

export class UnsignedTxBuilder implements TxBuilder {
  constructor(
    private readonly conn: Connection,
    private readonly ref: PoolRef,
  ) {}

  async buyPolicy(req: BuyRequest): Promise<{ transaction: string; policy: string }> {
    const holder = createNoopSigner(req.holder as Address);
    const { instruction, policy } = await buyIx(holder, this.ref, req, newNonce());
    const { value: blockhash } = await this.conn.rpc.getLatestBlockhash().send();
    const message = pipe(
      createTransactionMessage({ version: 0 }),
      (m) => setTransactionMessageFeePayer(holder.address, m),
      (m) => setTransactionMessageLifetimeUsingBlockhash(blockhash, m),
      (m) => appendTransactionMessageInstructions([getSetComputeUnitLimitInstruction({ units: CU_LIMIT }), instruction], m),
    );
    return { transaction: getBase64EncodedWireTransaction(compileTransaction(message)), policy };
  }
}
