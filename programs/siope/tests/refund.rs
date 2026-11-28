//! A worker paid the issuer but the program refused the cover (pool full, bad terms, stale quote):
//! the issuer sends the premium back with `refund_premium`, once, and only for a payment that
//! never bought a policy.

mod common;
use common::*;
use siope::state::PremiumReceipt;

const COVER: (u32, u16, u64) = (MUZAFFARPUR, 30, 50 * USDC);
const PREMIUM: u64 = 30 * USDC;

/// A real pool with an issuer holding one worker's 30 tUSDC premium in escrow.
fn paid() -> (Env, Keypair, Pubkey) {
    let mut env = Env::new();
    let issuer = env.funded(PREMIUM);
    let authority = env.authority.insecure_clone();
    env.set_issuer(&authority, key(&issuer)).unwrap();
    let worker = Pubkey::new_unique();
    env.token_account(ata(&worker, &env.mint), &worker, 0);
    (env, issuer, worker)
}

const REF: [u8; 32] = [5; 32];

#[test]
fn refused_order_is_refunded_to_the_worker() {
    let (mut env, issuer, worker) = paid();
    let huge = (KAPURTHALA, 365, 100 * USDC);
    let r = env.buy_for(&issuer, worker, huge, (REF, PREMIUM));
    assert_rejected(r, "ExposureCapReached");
    let before = env.pool();

    env.refund(&issuer, worker, REF, PREMIUM).unwrap();

    assert_eq!(env.balance(&ata(&worker, &env.mint)), PREMIUM);
    assert_eq!(env.balance_of(&issuer), 0);
    let r: PremiumReceipt = env.read(&premium_pda(&REF));
    assert!(r.refunded);
    assert_eq!(
        (r.holder, r.amount, r.policy),
        (worker, PREMIUM, Pubkey::default())
    );
    let after = env.pool();
    assert_eq!(
        (after.total_liquidity, after.total_exposure),
        (before.total_liquidity, before.total_exposure),
        "a refund never touches the pool"
    );
}

#[test]
fn one_refund_per_payment() {
    let (mut env, issuer, worker) = paid();
    env.refund(&issuer, worker, REF, PREMIUM / 2).unwrap();
    let again = env.refund(&issuer, worker, REF, PREMIUM / 2).unwrap_err();
    assert!(
        again.contains("already in use"),
        "second refund must fail: {again}"
    );
    assert_eq!(env.balance(&ata(&worker, &env.mint)), PREMIUM / 2);
}

#[test]
fn payment_that_bought_a_policy_cannot_be_refunded() {
    let (mut env, issuer, worker) = paid();
    env.buy_for(&issuer, worker, COVER, (REF, PREMIUM)).unwrap();
    env.airdrop(&key(&issuer));
    let e = env.refund(&issuer, worker, REF, PREMIUM).unwrap_err();
    assert!(
        e.contains("already in use"),
        "refund after buy must fail: {e}"
    );
    assert_eq!(env.balance(&ata(&worker, &env.mint)), 0);
}

#[test]
fn refunded_payment_cannot_buy_a_policy() {
    let (mut env, issuer, worker) = paid();
    env.refund(&issuer, worker, REF, 1).unwrap();
    let e = env
        .buy_for(&issuer, worker, COVER, (REF, PREMIUM))
        .unwrap_err();
    assert!(
        e.contains("already in use"),
        "buy after refund must fail: {e}"
    );
}

#[test]
fn only_the_pools_issuer_refunds() {
    let (mut env, _, worker) = paid();
    let mallory = env.funded(PREMIUM);
    assert_rejected(env.refund(&mallory, worker, REF, PREMIUM), "NotIssuer");
}

#[test]
fn refund_goes_only_to_the_paying_workers_account() {
    let (mut env, issuer, worker) = paid();
    let mallory = env.funded(0);
    let r = env.refund_to(
        &issuer,
        worker,
        ata(&key(&mallory), &env.mint),
        REF,
        PREMIUM,
    );
    assert_rejected(r, "ConstraintTokenOwner");
    assert_eq!(env.balance_of(&mallory), 0);
}

#[test]
fn refund_needs_an_amount_and_a_reference() {
    let (mut env, issuer, worker) = paid();
    assert_rejected(env.refund(&issuer, worker, REF, 0), "ZeroAmount");
    assert_rejected(
        env.refund(&issuer, worker, [0; 32], PREMIUM),
        "InvalidTerms",
    );
}

#[test]
fn refund_cannot_spend_more_than_the_escrow_holds() {
    let (mut env, issuer, worker) = paid();
    let e = env.refund(&issuer, worker, REF, PREMIUM + 1).unwrap_err();
    assert!(e.contains("insufficient funds"), "overdraw must fail: {e}");
    assert!(
        env.account(&premium_pda(&REF)).is_none(),
        "no receipt for a failed refund"
    );
}
