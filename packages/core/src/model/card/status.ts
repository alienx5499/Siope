// What a policy card shows, and the version that changes whenever that picture changes.
import type { CardStatus } from "./render";

type PolicyState = { status: "active" | "expired"; paidDays: number; endTs: number };

/** Paid once any day was paid; expired on chain or past the window end; otherwise active. */
export function cardStatus(p: PolicyState, now: number): CardStatus {
  if (p.paidDays > 0) return "paid";
  return p.status === "expired" || now > p.endTs ? "expired" : "active";
}

/**
 * Cache key for the card picture: "active", "expired", or "paid-<days>" (each payout adds days and changes
 * the amount shown). A URL carrying this version can be cached for good; the picture behind it never changes.
 */
export function cardVersion(p: PolicyState, now: number): string {
  const s = cardStatus(p, now);
  return s === "paid" ? `paid-${p.paidDays}` : s;
}
