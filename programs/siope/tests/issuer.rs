//! Cover bought for a worker whose wallet never signs: the pool's issuer spends the premium the
//! worker sent it, and the policy, its soulbound NFT and the payout all belong to the worker.

mod common;
use common::*;
use siope::state::{Policy, PremiumReceipt};

/// 30 days x 50 tUSDC in Muzaffarpur at the pool's 200 bps.
const COVER: (u32, u16, u64) = (MUZAFFARPUR, 30, 50 * USDC);
const PREMIUM: u64 = 30 * USDC;

/// A real pool whose authority named an issuer holding 100 tUSDC of worker premiums in escrow.
fn issuing() -> (Env, Keypair, Pubkey) {
    let mut env = Env::new();
    let issuer = env.funded(100 * USDC);
    let authority = env.authority.insecure_clone();
    env.set_issuer(&authority, key(&issuer)).unwrap();
    (env, issuer, Pubkey::new_unique())
}

fn reference(n: u8) -> [u8; 32] {
    [n; 32]
}

#[test]
fn issuer_buys_cover_that_lands_in_the_workers_wallet() {
    let (mut env, issuer, worker) = issuing();
    let vault = env.balance(&ata(&env.pool, &env.mint));
    let policy = env
        .buy_for(&issuer, worker, COVER, (reference(1), PREMIUM))
        .unwrap();

    let p: Policy = env.read(&policy);
    assert_eq!((p.holder, p.days, p.daily_cover), (worker, 30, 50 * USDC));
    assert_eq!(
        p.start_ts,
        START + 3 * DAY,
        "same waiting period as buy_policy"
    );
    assert_eq!(env.balance(&ata22(&worker, &policy_mint_pda(&policy))), 1);
    assert_eq!(env.balance_of(&issuer), 70 * USDC);
    assert_eq!(env.balance(&ata(&env.pool, &env.mint)), vault + PREMIUM);

    let r: PremiumReceipt = env.read(&premium_pda(&reference(1)));
    assert_eq!((r.holder, r.policy, r.amount), (worker, policy, PREMIUM));
}

#[test]
fn issued_policy_nft_is_soulbound() {
    let (mut env, issuer, _) = issuing();
    let worker = Keypair::new();
    let policy = env
        .buy_for(&issuer, key(&worker), COVER, (reference(1), PREMIUM))
        .unwrap();
    env.airdrop(&key(&worker));
    assert_soulbound(env.try_transfer_nft(&worker, policy));
}

#[test]
fn claim_pays_a_holder_who_never_signed() {
    let (mut env, issuer, worker) = issuing();
    let policy = env
        .buy_for(&issuer, worker, COVER, (reference(1), PREMIUM))
        .unwrap();
    let event = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    let cranker = env.funded(0);
    env.claim(&cranker, policy, event).unwrap();
    assert_eq!(env.balance(&ata(&worker, &env.mint)), 50 * USDC);
}

#[test]
fn only_the_named_issuer_can_buy_for_a_worker() {
    let (mut env, _, worker) = issuing();
    let mallory = env.funded(100 * USDC);
    let r = env.buy_for(&mallory, worker, COVER, (reference(1), PREMIUM));
    assert_rejected(r, "NotIssuer");
}

#[test]
fn buy_for_needs_an_issuer_set_by_the_pool_authority() {
    let mut env = Env::new();
    let issuer = env.funded(100 * USDC);
    let r = env.buy_for(
        &issuer,
        Pubkey::new_unique(),
        COVER,
        (reference(1), PREMIUM),
    );
    assert_rejected(r, "AccountNotInitialized");
    assert_rejected(env.set_issuer(&issuer, key(&issuer)), "ConstraintHasOne");
}

#[test]
fn one_transfer_buys_one_policy() {
    let (mut env, issuer, worker) = issuing();
    env.buy_for(&issuer, worker, COVER, (reference(1), PREMIUM))
        .unwrap();
    let again = env.buy_for(&issuer, worker, COVER, (reference(1), PREMIUM));
    let other = env.buy_for(
        &issuer,
        Pubkey::new_unique(),
        COVER,
        (reference(1), PREMIUM),
    );
    for r in [again, other] {
        let e = r.unwrap_err();
        assert!(e.contains("already in use"), "replay must fail: {e}");
    }
    assert_eq!(env.balance_of(&issuer), 70 * USDC);
}

#[test]
fn paid_amount_must_equal_the_premium() {
    let (mut env, issuer, worker) = issuing();
    for paid in [PREMIUM - 1, PREMIUM + 1] {
        let r = env.buy_for(&issuer, worker, COVER, (reference(2), paid));
        assert_rejected(r, "PremiumMismatch");
    }
    assert_rejected(
        env.buy_for(&issuer, worker, COVER, ([0; 32], PREMIUM)),
        "InvalidTerms",
    );
}

#[test]
fn buy_for_charges_the_district_rate_and_respects_the_cap() {
    let (mut env, issuer, worker) = issuing();
    let authority = env.authority.insecure_clone();
    env.set_risk(&authority, MUZAFFARPUR, 450).unwrap();
    // 1,500 cover at 450 bps = 67.5
    let r = env.buy_for(&issuer, worker, COVER, (reference(3), PREMIUM));
    assert_rejected(r, "PremiumMismatch");
    env.buy_for(&issuer, worker, COVER, (reference(3), 67_500_000))
        .unwrap();
    let huge = (KAPURTHALA, 365, 100 * USDC);
    let r = env.buy_for(&issuer, worker, huge, (reference(4), 730 * USDC));
    assert_rejected(r, "ExposureCapReached");
}

#[test]
fn wallet_buy_policy_still_works_next_to_an_issuer() {
    let (mut env, _, _) = issuing();
    let w = env.funded(100 * USDC);
    env.buy(&w, 1, MUZAFFARPUR, 30, 50 * USDC).unwrap();
    assert_eq!(env.balance_of(&w), 70 * USDC);
}
