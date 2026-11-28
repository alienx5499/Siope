// Reading a signature status at "confirmed" (supermajority voted; about a second on devnet). Shared by the
// server's send helper and the browser, so both wait the same way. No Node imports: the browser loads this.
import type { PollPlan } from "@siope/core/flows/concurrency";

/** First check after 250 ms, then 1.5x longer up to 1 s; a slot is about 400 ms. */
export const CONFIRM_POLL: PollPlan = { firstMs: 250, maxMs: 1_000, timeoutMs: 60_000 };

type Status = { err: unknown; confirmationStatus?: string | null } | null | undefined;

/** true once confirmed or finalized, undefined while not yet; throws if the transaction failed. */
export function confirmedStatus(signature: string, st: Status): true | undefined {
  if (st?.err) throw new Error(`transaction ${signature} failed: ${JSON.stringify(st.err, (_k, v) => (typeof v === "bigint" ? v.toString() : v))}`);
  return st?.confirmationStatus === "confirmed" || st?.confirmationStatus === "finalized" ? true : undefined;
}
