// Cover arithmetic, identical to the on-chain rules (programs/siope/src/rules.rs).
export const DAY = 86_400;
const BPS = 10_000n;

export type PoolTerms = {
  premiumBps: number;
  maxExposureBps: number;
  maxDaysPerEvent: number;
  waitingSecs: number;
  claimGraceSecs: number;
  demo: boolean;
};

export function maxPayout(dailyCover: bigint, days: number): bigint {
  return dailyCover * BigInt(days);
}

export function premium(dailyCover: bigint, days: number, premiumBps: number): bigint {
  return (maxPayout(dailyCover, days) * BigInt(premiumBps)) / BPS;
}

/** Lost days in the overlap of two windows; a started day counts. 0 when they do not overlap. */
export function overlapDays(evStart: number, evEnd: number, polStart: number, polEnd: number): number {
  const start = Math.max(evStart, polStart);
  const end = Math.min(evEnd, polEnd);
  return end <= start ? 0 : Math.ceil((end - start) / DAY);
}

export function daysToPay(overlap: number, maxPerEvent: number, days: number, paidDays: number): number {
  return Math.max(0, Math.min(overlap, maxPerEvent, days - paidDays));
}

export type Quote = { premium: bigint; maxPayout: bigint; startsAt: number; endsAt: number };

/** A number field while the user types: empty stays empty (0) so a value can be retyped, otherwise clamped to 1..max. */
export function fieldValue(raw: string, max = Number.MAX_SAFE_INTEGER): number {
  return raw.trim() === "" ? 0 : Math.max(1, Math.min(max, Math.floor(Number(raw)) || 1));
}

export function quote(terms: PoolTerms, dailyCover: bigint, days: number, now: number): Quote {
  const startsAt = now + terms.waitingSecs;
  return {
    premium: premium(dailyCover, days, terms.premiumBps),
    maxPayout: maxPayout(dailyCover, days),
    startsAt,
    endsAt: startsAt + days * DAY,
  };
}
