// Cover paid by a plain token transfer from a wallet that cannot sign program calls (a Pollar
// wallet): what the transfer paid, and the one-time reference the program keys its receipt on.
import { sha256 } from "./evidence";

export type TokenBalance = { owner: string; mint: string; amount: bigint };
/** A confirmed transaction's token balances before and after, as the chain reports them. */
export type TokenTransfer = { ok: boolean; pre: TokenBalance[]; post: TokenBalance[] };

function held(rows: TokenBalance[], owner: string, mint: string): bigint {
  return rows.reduce((s, r) => (r.owner === owner && r.mint === mint ? s + r.amount : s), 0n);
}

/** What `holder` paid `issuer` in `mint` in this transaction; 0n when it failed or moved nothing between them. */
export function paidTo(t: TokenTransfer, who: { holder: string; issuer: string; mint: string }): bigint {
  if (!t.ok || who.holder === who.issuer) return 0n;
  const received = held(t.post, who.issuer, who.mint) - held(t.pre, who.issuer, who.mint);
  const sent = held(t.pre, who.holder, who.mint) - held(t.post, who.holder, who.mint);
  return received > 0n && sent >= received ? received : 0n;
}

/** sha256 of the funding transfer's signature: the PremiumReceipt seed, so one transfer buys one policy. */
export const referenceOf = (signature: string): Promise<Uint8Array> => sha256(signature);

/** Policy PDA nonce from the reference (first 8 bytes, little endian): a retry lands on the same policy. */
export function nonceOf(reference: Uint8Array): bigint {
  return new DataView(reference.buffer, reference.byteOffset, 8).getBigUint64(0, true);
}
