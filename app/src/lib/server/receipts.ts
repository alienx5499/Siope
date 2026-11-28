// Paid amount for a policy card: the latest claim receipt, if any.
import "server-only";
import type { Address } from "@solana/kit";
import { fetchAllMaybeClaimReceipt } from "@siope/client";
import type { PolicyView } from "@siope/core/flows/interfaces";
import type { PoolName } from "@siope/core/flows/lookup";
import { receiptPda } from "@siope/adapters/solana/addresses";
import { deps } from "./deps";

export async function paidFor(p: PolicyView, pool: PoolName): Promise<{ amount: bigint; at: number } | undefined> {
  if (p.paidDays === 0) return undefined;
  const { conn, readers } = deps();
  const events = await readers[pool].events();
  const addresses = await Promise.all(
    events.filter((e) => e.districtCode === p.districtCode).map((e) => receiptPda(p.address as Address, e.address as Address)),
  );
  // One getMultipleAccounts call instead of one RPC per event.
  const receipts = await fetchAllMaybeClaimReceipt(conn.rpc, addresses);
  const paid = receipts.filter((r) => r.exists).map((r) => (r.exists ? r.data : null)!);
  if (paid.length === 0) return undefined;
  return { amount: paid.reduce((s, r) => s + r.amount, 0n), at: Math.max(...paid.map((r) => Number(r.paidAt))) };
}
