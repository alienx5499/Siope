// Tells an order the Siope program turned down (refund the payment) from a failure to reach the
// chain (keep the payment, retry later).
import { isSolanaError, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM } from "@solana/kit";
import {
  SIOPE_ERROR__EXPOSURE_CAP_REACHED,
  SIOPE_ERROR__INVALID_TERMS,
  SIOPE_ERROR__OVERFLOW,
  SIOPE_ERROR__PREMIUM_MISMATCH,
  SIOPE_ERROR__ZERO_AMOUNT,
} from "@siope/client";

/** Program errors that mean "this order cannot be filled", in words a worker can read. */
const REFUSALS: Record<number, string> = {
  [SIOPE_ERROR__EXPOSURE_CAP_REACHED]: "The pool cannot take this much cover right now.",
  [SIOPE_ERROR__INVALID_TERMS]: "The program refused these cover terms.",
  [SIOPE_ERROR__PREMIUM_MISMATCH]: "The premium changed before the order went through.",
  [SIOPE_ERROR__ZERO_AMOUNT]: "This cover is too small to price.",
  [SIOPE_ERROR__OVERFLOW]: "These cover terms are too large.",
};

/** Why the program refused instruction `index` of a transaction, or null for any other failure. */
export function refusalReason(e: unknown, index: number): string | null {
  for (let c: unknown = e; c instanceof Error; c = c.cause) {
    if (isSolanaError(c, SOLANA_ERROR__INSTRUCTION_ERROR__CUSTOM) && c.context.index === index) return REFUSALS[Number(c.context.code)] ?? null;
  }
  return null;
}
