// Plain token transfers: reading a worker's premium payment, and server-signed faucet sends.
import type { Address, KeyPairSigner, Signature } from "@solana/kit";
import { getCreateAssociatedTokenIdempotentInstructionAsync, getTransferCheckedInstruction } from "@solana-program/token";
import type { FaucetSender, TransferReader } from "@siope/core/flows/interfaces";
import type { TokenBalance, TokenTransfer } from "@siope/core/model/sponsored";
import { ata } from "./addresses";
import type { Connection } from "./rpc";

/** Same amount as the program's FAUCET_AMOUNT: 10,000 tUSDC. */
export const FAUCET_AMOUNT = 10_000_000_000n;
const DECIMALS = 6;

type RpcBalance = { owner?: string; mint: string; uiTokenAmount: { amount: string } };
const rows = (b: readonly RpcBalance[] | null | undefined): TokenBalance[] =>
  (b ?? []).map((x) => ({ owner: x.owner ?? "", mint: x.mint, amount: BigInt(x.uiTokenAmount.amount) }));

export class ChainTransfers implements TransferReader {
  constructor(private readonly conn: Connection) {}

  async tokenTransfer(signature: string): Promise<TokenTransfer | null> {
    const tx = await this.conn.rpc
      .getTransaction(signature as Signature, { commitment: "confirmed", encoding: "jsonParsed", maxSupportedTransactionVersion: 0 })
      .send();
    if (!tx?.meta) return null;
    const meta = tx.meta as unknown as { err: unknown; preTokenBalances?: RpcBalance[]; postTokenBalances?: RpcBalance[] };
    return { ok: meta.err === null, pre: rows(meta.preTokenBalances), post: rows(meta.postTokenBalances) };
  }
}

/** Sends from the faucet authority's own token account; it pays the recipient's account rent if needed. */
export class ChainFaucet implements FaucetSender {
  constructor(
    private readonly conn: Connection,
    private readonly mint: Address,
    private readonly authority: KeyPairSigner,
  ) {}

  async send(to: string): Promise<string> {
    const owner = to as Address;
    const create = await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: this.authority, owner, mint: this.mint });
    const transfer = getTransferCheckedInstruction({
      source: await ata(this.authority.address, this.mint),
      mint: this.mint,
      destination: await ata(owner, this.mint),
      authority: this.authority,
      amount: FAUCET_AMOUNT,
      decimals: DECIMALS,
    });
    return this.conn.send(this.authority, [create, transfer]);
  }
}
