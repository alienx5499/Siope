//! Pure cover rules: no accounts, no clock. Handlers call these and store the results.

use crate::error::SiopeError;

pub const DAY: i64 = 86_400;
pub const BPS: u64 = 10_000;

type R<T> = core::result::Result<T, SiopeError>;

fn mul_div(a: u64, b: u64, c: u64) -> R<u64> {
    if c == 0 {
        return Err(SiopeError::Overflow);
    }
    let v = (a as u128) * (b as u128) / (c as u128);
    u64::try_from(v).map_err(|_| SiopeError::Overflow)
}

/// Premium for `days` of cover at `daily_cover`, priced at `premium_bps` of the cover per day.
pub fn premium(daily_cover: u64, days: u16, premium_bps: u16) -> R<u64> {
    let cover = cover_amount(daily_cover, days)?;
    mul_div(cover, premium_bps as u64, BPS)
}

/// Cover for `days` days at `daily_cover`: the most a policy can pay, and the payout for paid days.
pub fn cover_amount(daily_cover: u64, days: u16) -> R<u64> {
    daily_cover
        .checked_mul(days as u64)
        .ok_or(SiopeError::Overflow)
}

/// The cover window: it opens after the pool's waiting period and runs `days` whole days.
pub fn cover_window(now: i64, waiting_secs: i64, days: u16) -> R<(i64, i64)> {
    let start = now.checked_add(waiting_secs).ok_or(SiopeError::Overflow)?;
    let end = (days as i64)
        .checked_mul(DAY)
        .and_then(|len| start.checked_add(len))
        .ok_or(SiopeError::Overflow)?;
    Ok((start, end))
}

/// The faucet pays a wallet once per day; `last_claim` is None before its first claim.
pub fn faucet_ready(last_claim: Option<i64>, now: i64) -> bool {
    last_claim.is_none_or(|last| now >= last.saturating_add(DAY))
}

/// New policies may only add exposure while it stays within `max_exposure_bps` of liquidity.
pub fn check_exposure(liquidity: u64, exposure: u64, added: u64, max_exposure_bps: u16) -> R<u64> {
    let next = exposure.checked_add(added).ok_or(SiopeError::Overflow)?;
    if next > mul_div(liquidity, max_exposure_bps as u64, BPS)? {
        return Err(SiopeError::ExposureCapReached);
    }
    Ok(next)
}

/// Days of income lost in the overlap of the event and policy windows.
/// A started day counts as a lost day: a worker cut off at noon loses that day's orders.
pub fn overlap_days(ev_start: i64, ev_end: i64, pol_start: i64, pol_end: i64) -> R<u16> {
    let start = ev_start.max(pol_start);
    let end = ev_end.min(pol_end);
    if end <= start {
        return Err(SiopeError::OutsideCoverWindow);
    }
    let secs = end - start;
    let days = (secs + DAY - 1) / DAY;
    u16::try_from(days).map_err(|_| SiopeError::Overflow)
}

/// Days to pay for one event: the overlap, capped per event and by the days the policy has left.
pub fn days_to_pay(overlap: u16, max_days_per_event: u16, days: u16, paid_days: u16) -> R<u16> {
    let left = days.saturating_sub(paid_days);
    let pay = overlap.min(max_days_per_event).min(left);
    if pay == 0 {
        return Err(SiopeError::NothingToPay);
    }
    Ok(pay)
}

/// LP shares minted for a deposit: 1:1 into an empty pool, pro rata after.
pub fn shares_for_deposit(amount: u64, liquidity: u64, total_shares: u64) -> R<u64> {
    if total_shares == 0 || liquidity == 0 {
        return Ok(amount);
    }
    mul_div(amount, total_shares, liquidity)
}

/// Tokens returned for burning `shares`; refused if it would leave exposure uncovered.
pub fn withdraw_amount(shares: u64, liquidity: u64, total_shares: u64, exposure: u64) -> R<u64> {
    if shares > total_shares {
        return Err(SiopeError::InsufficientShares);
    }
    let amount = mul_div(shares, liquidity, total_shares)?;
    let free = liquidity.saturating_sub(exposure);
    if amount > free {
        return Err(SiopeError::LiquidityLocked);
    }
    Ok(amount)
}

/// Premium rate for a policy: the district's own rate once the pool authority has set one, else
/// the pool's default.
pub fn district_premium_bps(district_bps: Option<u16>, pool_bps: u16) -> u16 {
    district_bps.unwrap_or(pool_bps)
}

/// A district premium rate must charge something and never more than the cover itself.
pub fn check_premium_bps(bps: u16) -> R<u16> {
    if bps == 0 || bps as u64 > BPS {
        return Err(SiopeError::InvalidTerms);
    }
    Ok(bps)
}

/// Bit for attestor `index` in an event's attestation bitmap.
pub fn attestor_bit(index: usize) -> u8 {
    1u8 << index
}

#[cfg(test)]
mod tests {
    use super::*;

    const U: u64 = 1_000_000;

    #[test]
    fn premium_is_bps_of_total_cover() {
        // 500 tUSDC/day for 30 days at 2% = 300 tUSDC
        assert_eq!(premium(500 * U, 30, 200).unwrap(), 300 * U);
    }

    #[test]
    fn cover_window_opens_after_the_wait() {
        assert_eq!(
            cover_window(100, 3 * DAY, 2).unwrap(),
            (100 + 3 * DAY, 100 + 5 * DAY)
        );
        assert_eq!(cover_window(100, 0, 1).unwrap(), (100, 100 + DAY));
        assert_eq!(cover_window(i64::MAX, 1, 1), Err(SiopeError::Overflow));
    }

    #[test]
    fn faucet_pays_once_a_day() {
        assert!(faucet_ready(None, 0));
        assert!(!faucet_ready(Some(1_000), 1_000 + DAY - 1));
        assert!(faucet_ready(Some(1_000), 1_000 + DAY));
    }

    #[test]
    fn district_rate_overrides_pool_default() {
        assert_eq!(district_premium_bps(Some(450), 200), 450);
        assert_eq!(district_premium_bps(None, 200), 200);
        assert_eq!(check_premium_bps(2000).unwrap(), 2000);
        assert_eq!(check_premium_bps(0), Err(SiopeError::InvalidTerms));
        assert_eq!(check_premium_bps(10_001), Err(SiopeError::InvalidTerms));
    }

    #[test]
    fn exposure_cap_blocks_over_limit() {
        assert_eq!(check_exposure(1000 * U, 0, 800 * U, 8000).unwrap(), 800 * U);
        assert_eq!(
            check_exposure(1000 * U, 800 * U, 1, 8000),
            Err(SiopeError::ExposureCapReached)
        );
    }

    #[test]
    fn partial_day_counts_as_lost_day() {
        // 46 h shutdown (Muzaffarpur, Jul 2026) is two lost days
        assert_eq!(overlap_days(0, 46 * 3600, 0, 30 * DAY).unwrap(), 2);
        assert_eq!(overlap_days(0, DAY, 0, 30 * DAY).unwrap(), 1);
        assert_eq!(overlap_days(0, DAY + 1, 0, 30 * DAY).unwrap(), 2);
    }

    #[test]
    fn overlap_is_clipped_to_policy_window() {
        // event runs 10 days, policy starts on day 8
        assert_eq!(overlap_days(0, 10 * DAY, 8 * DAY, 40 * DAY).unwrap(), 2);
    }

    #[test]
    fn no_overlap_is_rejected() {
        assert_eq!(
            overlap_days(0, DAY, DAY, 2 * DAY),
            Err(SiopeError::OutsideCoverWindow)
        );
        assert_eq!(
            overlap_days(5 * DAY, 6 * DAY, 0, 5 * DAY),
            Err(SiopeError::OutsideCoverWindow)
        );
    }

    #[test]
    fn pay_is_capped_by_event_max_and_days_left() {
        assert_eq!(days_to_pay(10, 3, 30, 0).unwrap(), 3);
        assert_eq!(days_to_pay(2, 3, 30, 29).unwrap(), 1);
        assert_eq!(days_to_pay(2, 3, 30, 30), Err(SiopeError::NothingToPay));
    }

    #[test]
    fn shares_are_pro_rata() {
        assert_eq!(shares_for_deposit(100, 0, 0).unwrap(), 100);
        // pool earned premiums: 1000 liquidity backs 500 shares
        assert_eq!(shares_for_deposit(100, 1000, 500).unwrap(), 50);
    }

    #[test]
    fn withdraw_blocked_while_exposure_exceeds_free_liquidity() {
        assert_eq!(withdraw_amount(50, 1000, 100, 400).unwrap(), 500);
        assert_eq!(
            withdraw_amount(70, 1000, 100, 400),
            Err(SiopeError::LiquidityLocked)
        );
        assert_eq!(
            withdraw_amount(101, 1000, 100, 0),
            Err(SiopeError::InsufficientShares)
        );
    }
}
