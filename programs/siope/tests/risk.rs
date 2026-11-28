//! District pricing: the pool authority sets a premium rate per district; buy_policy charges it.

mod common;
use common::*;
use siope::state::DistrictRisk;

#[test]
fn buy_charges_the_pool_default_until_a_district_is_priced() {
    let mut env = Env::new();
    let w = env.funded(100 * USDC);
    env.buy(&w, 1, MUZAFFARPUR, 30, 50 * USDC).unwrap();
    // 1,500 cover at the pool's 200 bps
    assert_eq!(env.balance_of(&w), 70 * USDC);
}

#[test]
fn buy_charges_the_district_rate_once_set() {
    let mut env = Env::new();
    let authority = env.authority.insecure_clone();
    env.set_risk(&authority, MUZAFFARPUR, 450).unwrap();
    let r: DistrictRisk = env.read(&risk_pda(&env.pool, MUZAFFARPUR));
    assert_eq!(
        (r.district_code, r.premium_bps, r.pool),
        (MUZAFFARPUR, 450, env.pool)
    );

    let w = env.funded(100 * USDC);
    env.buy(&w, 1, MUZAFFARPUR, 30, 50 * USDC).unwrap();
    // 1,500 cover at 450 bps = 67.5
    assert_eq!(env.balance_of(&w), 100 * USDC - 67_500_000);
    assert_eq!(env.pool().total_liquidity, 10_000 * USDC + 67_500_000);
}

#[test]
fn authority_can_reprice_a_district() {
    let mut env = Env::new();
    let authority = env.authority.insecure_clone();
    env.set_risk(&authority, KAPURTHALA, 900).unwrap();
    env.set_risk(&authority, KAPURTHALA, 100).unwrap();
    let r: DistrictRisk = env.read(&risk_pda(&env.pool, KAPURTHALA));
    assert_eq!(r.premium_bps, 100);
}

#[test]
fn only_the_pool_authority_prices_districts() {
    let mut env = Env::new();
    let mallory = env.funded(0);
    assert_rejected(env.set_risk(&mallory, MUZAFFARPUR, 100), "ConstraintHasOne");
}

#[test]
fn district_rate_must_be_within_one_and_ten_thousand_bps() {
    let mut env = Env::new();
    let authority = env.authority.insecure_clone();
    assert_rejected(env.set_risk(&authority, MUZAFFARPUR, 0), "InvalidTerms");
    assert_rejected(
        env.set_risk(&authority, MUZAFFARPUR, 10_001),
        "InvalidTerms",
    );
    assert_rejected(env.set_risk(&authority, 0, 200), "InvalidTerms");
}

#[test]
fn buyer_cannot_borrow_a_cheaper_districts_rate() {
    let mut env = Env::new();
    let authority = env.authority.insecure_clone();
    env.set_risk(&authority, MUZAFFARPUR, 2_000).unwrap();
    env.set_risk(&authority, KAPURTHALA, 100).unwrap();
    let w = env.funded(1_000 * USDC);
    let cheap = risk_pda(&env.pool, KAPURTHALA);
    let r = env.buy_with_risk(&w, (1, MUZAFFARPUR), 30, 50 * USDC, cheap);
    assert_rejected(r, "ConstraintSeeds");
}
