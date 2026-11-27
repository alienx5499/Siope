//! Happy paths: liquidity, buying cover, attesting, paying out, expiring.

mod common;
use common::*;
use siope::state::{ClaimReceipt, Event, LpPosition, Policy, PolicyStatus};

#[test]
fn init_pool_records_terms_and_attestors() {
    let env = Env::with_pool(false, 0);
    let p = env.pool();
    assert_eq!(
        p.attestors,
        [key(&env.attestors[0]), key(&env.attestors[1])]
    );
    assert_eq!(p.terms.waiting_secs, 3 * DAY);
    assert_eq!(p.total_liquidity, 0);
}

#[test]
fn real_pool_needs_a_waiting_period() {
    let mut env = Env::bare();
    let mut t = terms(false);
    t.waiting_secs = 0;
    assert_rejected(env.init_pool(t), "InvalidTerms");
}

#[test]
fn pool_needs_two_different_attestors() {
    let mut env = Env::bare();
    let a = key(&env.attestors[0]);
    assert_rejected(env.init_pool_with(terms(false), [a, a]), "InvalidAttestors");
}

#[test]
fn deposit_mints_shares_and_moves_tokens() {
    let (env, lp) = Env::with_lp(1_000 * USDC);
    let pos: LpPosition = env.read(&lp_pda(&env.pool, &key(&lp)));
    assert_eq!(pos.shares, 1_000 * USDC);
    assert_eq!(env.pool().total_liquidity, 1_000 * USDC);
    assert_eq!(env.balance(&ata(&env.pool, &env.mint)), 1_000 * USDC);
    assert_eq!(env.balance_of(&lp), 0);
}

#[test]
fn buy_policy_takes_premium_and_adds_exposure() {
    let (env, w, policy) = covered();
    // 50/day x 30 days = 1,500 cover; 2% premium = 30
    assert_eq!(env.balance_of(&w), 70 * USDC);
    let p = env.pool();
    assert_eq!(p.total_exposure, 1_500 * USDC);
    assert_eq!(p.total_liquidity, 10_030 * USDC);
    let pol: Policy = env.read(&policy);
    assert_eq!(pol.start_ts, START + 3 * DAY);
    assert_eq!(pol.end_ts, START + 33 * DAY);
    assert_eq!(pol.status, PolicyStatus::Active);
}

#[test]
fn quorum_confirms_event_and_claim_pays_holder() {
    let (mut env, w, policy) = covered();
    // 46 h shutdown inside the cover window: two lost days
    let start = START + 5 * DAY;
    let r = report(MUZAFFARPUR, start, start + 46 * HOUR);
    let a0 = env.attestors[0].insecure_clone();
    let event = env.attest_as(&a0, r).unwrap();
    assert!(!env.read::<Event>(&event).confirmed);
    let event = env.confirm_second(r);
    assert!(env.read::<Event>(&event).confirmed);

    let cranker = env.funded(0); // anyone can crank; the money goes to the holder
    env.claim(&cranker, policy, event).unwrap();
    assert_eq!(env.balance_of(&w), 70 * USDC + 100 * USDC);
    assert_eq!(env.balance_of(&cranker), 0);
    let pol: Policy = env.read(&policy);
    assert_eq!(pol.paid_days, 2);
    let receipt: ClaimReceipt = env.read(&claim_pda(&policy, &event));
    assert_eq!(receipt.amount, 100 * USDC);
    assert_eq!(env.pool().total_exposure, 1_400 * USDC);
}

#[test]
fn payout_capped_at_max_days_per_event() {
    let (mut env, w, policy) = covered();
    let start = START + 4 * DAY;
    let event = env.confirm(report(MUZAFFARPUR, start, start + 10 * DAY));
    env.claim(&w, policy, event).unwrap();
    assert_eq!(env.read::<Policy>(&policy).paid_days, 3);
    assert_eq!(env.balance_of(&w), 70 * USDC + 150 * USDC);
}

#[test]
fn second_event_pays_again() {
    let (mut env, w, policy) = covered();
    let e1 = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 4 * DAY + HOUR));
    let e2 = env.confirm(report(
        MUZAFFARPUR,
        START + 10 * DAY,
        START + 10 * DAY + HOUR,
    ));
    env.claim(&w, policy, e1).unwrap();
    env.claim(&w, policy, e2).unwrap();
    assert_eq!(env.read::<Policy>(&policy).paid_days, 2);
}

#[test]
fn expire_releases_open_exposure_after_grace() {
    let (mut env, w, policy) = covered();
    let end = env.read::<Policy>(&policy).end_ts;
    env.warp(end + 7 * DAY - 1);
    assert_rejected(env.expire(&w, policy), "PolicyStillOpen");
    env.warp(end + 7 * DAY);
    env.expire(&w, policy).unwrap();
    assert_eq!(env.pool().total_exposure, 0);
    assert_eq!(env.read::<Policy>(&policy).status, PolicyStatus::Expired);
    assert_rejected(env.expire(&w, policy), "PolicyNotActive");
}

#[test]
fn lp_earns_premiums_on_withdraw() {
    let (mut env, lp) = Env::with_lp(1_000 * USDC);
    let w = env.funded(100 * USDC);
    let policy = env.buy(&w, 1, MUZAFFARPUR, 10, 10 * USDC).unwrap(); // premium 2
    let end = env.read::<Policy>(&policy).end_ts;
    env.warp(end + 7 * DAY);
    env.expire(&w, policy).unwrap();
    env.withdraw(&lp, 1_000 * USDC).unwrap();
    assert_eq!(env.balance_of(&lp), 1_002 * USDC);
}

#[test]
fn demo_pool_has_no_wait_and_takes_replays() {
    let mut env = Env::with_pool(true, 10_000 * USDC);
    let w = env.funded(100 * USDC);
    let policy = env.buy(&w, 1, KAPURTHALA, 7, 20 * USDC).unwrap();
    assert_eq!(env.read::<Policy>(&policy).start_ts, START);
    // Kapurthala, Sep 2026: 28 Sep 10:00 to 30 Sep 14:06, replayed from now
    let mut r = report(KAPURTHALA, START + 60, START + 60 + 52 * HOUR + 6 * 60);
    r.replay = true;
    let event = env.confirm(r);
    assert!(env.read::<Event>(&event).replay);
    let before = env.balance_of(&w);
    env.claim(&w, policy, event).unwrap();
    assert_eq!(env.balance_of(&w) - before, 60 * USDC);
}

#[test]
fn faucet_sends_10k_once_per_day() {
    let mut env = Env::bare();
    let u = env.funded(0);
    env.faucet(&u).unwrap();
    assert_eq!(env.balance_of(&u), 10_000 * USDC);
    assert_rejected(env.faucet(&u), "FaucetCooldown");
    env.warp(START + DAY);
    env.faucet(&u).unwrap();
    assert_eq!(env.balance_of(&u), 20_000 * USDC);
}

#[test]
fn buy_mints_one_soulbound_policy_nft_to_holder() {
    let (mut env, w, policy) = covered();
    let mint = policy_mint_pda(&policy);
    assert_eq!(env.read::<Policy>(&policy).mint, mint);
    let nft = env
        .account(&ata22(&key(&w), &mint))
        .expect("holder NFT account");
    assert_eq!(u64::from_le_bytes(nft.data[64..72].try_into().unwrap()), 1);
    let m = env.account(&mint).expect("mint");
    assert_eq!(&m.data[0..4], &[0, 0, 0, 0], "mint authority revoked");
    assert_eq!(
        u64::from_le_bytes(m.data[36..44].try_into().unwrap()),
        1,
        "supply 1"
    );
    let text = String::from_utf8_lossy(&m.data);
    assert!(
        text.contains("Siope Policy No. 000001")
            && text.contains("district_lgd")
            && text.contains("208")
    );
    assert!(text.contains(&format!(
        "https://siope.test/api/policy/{policy}/metadata.json"
    )));
    let second = env.buy(&w, 2, MUZAFFARPUR, 1, USDC).unwrap();
    assert_eq!(env.read::<Policy>(&second).serial, 2);
}

#[test]
fn close_after_expiry_refunds_rent_to_holder() {
    let (mut env, w, policy) = covered();
    let mint = policy_mint_pda(&policy);
    let nft = ata22(&key(&w), &mint);
    let rent = env.lamports(&policy) + env.lamports(&mint) + env.lamports(&nft);
    assert_rejected(env.close_policy(&w, policy), "PolicyStillOpen");
    let end = env.read::<Policy>(&policy).end_ts;
    env.warp(end + 7 * DAY);
    env.expire(&w, policy).unwrap();
    let before = env.lamports(&key(&w));
    env.close_policy(&w, policy).unwrap();
    assert!(env.account(&policy).is_none_or(|a| a.lamports == 0));
    assert!(env.account(&mint).is_none_or(|a| a.lamports == 0));
    // holder pays one signature fee (5,000 lamports)
    assert_eq!(env.lamports(&key(&w)), before + rent - 5_000);
}

#[test]
fn close_after_full_payout() {
    let mut env = Env::new();
    let w = env.funded(100 * USDC);
    let policy = env.buy(&w, 1, MUZAFFARPUR, 2, 50 * USDC).unwrap();
    let event = env.confirm(report(MUZAFFARPUR, START + 3 * DAY, START + 5 * DAY));
    env.claim(&w, policy, event).unwrap();
    env.close_policy(&w, policy).unwrap();
}

#[test]
fn display_settings_flow_into_new_policy_nfts() {
    let mut env = Env::new();
    let auth = env.authority.insecure_clone();
    env.set_display(&auth, "https://siope.app", [0xab; 32])
        .unwrap();
    let w = env.funded(100 * USDC);
    let policy = env.buy(&w, 1, MUZAFFARPUR, 30, 50 * USDC).unwrap();
    let m = env.account(&policy_mint_pda(&policy)).unwrap();
    let text = String::from_utf8_lossy(&m.data);
    assert!(text.contains(&"ab".repeat(32)));
    assert!(text.contains("https://siope.app/api/policy/"));
}
