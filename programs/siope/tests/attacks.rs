//! Every rule an attacker would try to break.

mod common;
use common::*;
use siope::state::Policy;

#[test]
fn double_claim_same_event_is_rejected() {
    let (mut env, w, policy) = covered();
    let event = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    env.claim(&w, policy, event).unwrap();
    let paid = env.balance_of(&w);
    // the receipt PDA already exists, so init fails
    let second = env.claim(&w, policy, event);
    assert!(second.unwrap_err().contains("already in use"));
    assert_eq!(env.balance_of(&w), paid);
}

#[test]
fn wrong_district_is_rejected() {
    let (mut env, w, policy) = covered();
    let event = env.confirm(report(KAPURTHALA, START + 4 * DAY, START + 5 * DAY));
    assert_rejected(env.claim(&w, policy, event), "DistrictMismatch");
}

#[test]
fn event_during_waiting_period_is_rejected() {
    let (mut env, w, policy) = covered();
    // shutdown already under way when cover was bought: ends before the window opens
    let event = env.confirm(report(MUZAFFARPUR, START - DAY, START + 2 * DAY));
    assert_rejected(env.claim(&w, policy, event), "OutsideCoverWindow");
}

#[test]
fn event_after_policy_end_is_rejected() {
    let (mut env, w, policy) = covered();
    let end = env.read::<Policy>(&policy).end_ts;
    let event = env.confirm(report(MUZAFFARPUR, end, end + DAY));
    assert_rejected(env.claim(&w, policy, event), "OutsideCoverWindow");
}

#[test]
fn non_attestor_cannot_attest() {
    let (mut env, _, _) = covered();
    let mallory = env.funded(0);
    let r = report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY);
    assert_rejected(env.attest_as(&mallory, r), "NotAttestor");
}

#[test]
fn one_attestor_is_not_quorum() {
    let (mut env, w, policy) = covered();
    let a0 = env.attestors[0].insecure_clone();
    let r = report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY);
    let event = env.attest_as(&a0, r).unwrap();
    assert_rejected(env.attest_as(&a0, r), "AlreadyAttested");
    assert_rejected(env.claim(&w, policy, event), "EventNotConfirmed");
}

#[test]
fn attestors_must_agree_on_evidence() {
    let (mut env, _, _) = covered();
    let [a0, a1] = [
        env.attestors[0].insecure_clone(),
        env.attestors[1].insecure_clone(),
    ];
    let r = report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY);
    env.attest_as(&a0, r).unwrap();
    let mut longer = r;
    longer.end_ts += 10 * DAY;
    assert_rejected(env.attest_as(&a1, longer), "EvidenceMismatch");
    let mut other = r;
    other.evidence_hash = [1u8; 32];
    assert_rejected(env.attest_as(&a1, other), "EvidenceMismatch");
}

#[test]
fn replay_rejected_in_real_pool() {
    let (mut env, _, _) = covered();
    let a0 = env.attestors[0].insecure_clone();
    let mut r = report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY);
    r.replay = true;
    assert_rejected(env.attest_as(&a0, r), "ReplayNotAllowed");
}

#[test]
fn withdraw_blocked_while_exposure_exceeds_free_liquidity() {
    let (mut env, lp) = Env::with_lp(1_000 * USDC);
    let w = env.funded(100 * USDC);
    env.buy(&w, 1, MUZAFFARPUR, 20, 30 * USDC).unwrap(); // 600 exposure, 12 premium
    // free = 1,012 - 600 = 412; 500 shares are worth 506
    assert_rejected(env.withdraw(&lp, 500 * USDC), "LiquidityLocked");
    env.withdraw(&lp, 400 * USDC).unwrap();
}

#[test]
fn cover_beyond_exposure_cap_is_rejected() {
    let mut env = Env::with_pool(false, 1_000 * USDC);
    let w = env.funded(1_000 * USDC);
    // cap 80% of 1,000 (+premium): 900 cover is over it
    assert_rejected(
        env.buy(&w, 1, MUZAFFARPUR, 30, 30 * USDC),
        "ExposureCapReached",
    );
    env.buy(&w, 2, MUZAFFARPUR, 26, 30 * USDC).unwrap(); // 780
}

#[test]
fn claim_cannot_redirect_payout() {
    let (mut env, w, policy) = covered();
    let event = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    let thief = env.funded(0);
    let t = key(&thief);
    // the thief holds no policy NFT, and `has_one = holder` would stop the swap anyway
    assert_rejected(
        env.claim_for(&thief, policy, event, t),
        "AccountNotInitialized",
    );
    assert_eq!(env.balance_of(&w), 70 * USDC);
}

#[test]
fn event_from_another_pool_is_rejected() {
    let (mut env, w, policy) = covered();
    // a second pool run by an attacker with attestors they control
    let mut other = Env::bare();
    std::mem::swap(&mut other.svm, &mut env.svm);
    other.mint = env.mint;
    other.airdrop(&key(&other.authority.insecure_clone()));
    for a in [key(&other.attestors[0]), key(&other.attestors[1])] {
        other.airdrop(&a);
    }
    other.init_pool(terms(false)).unwrap();
    let event = other.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    std::mem::swap(&mut other.svm, &mut env.svm);
    let r = env.claim(&w, policy, event);
    assert!(r.unwrap_err().contains("ConstraintHasOne"));
}

#[test]
fn policy_nft_cannot_be_transferred() {
    let (mut env, w, policy) = covered();
    assert_soulbound(env.try_transfer_nft(&w, policy));
}

#[test]
fn claim_without_policy_nft_is_rejected() {
    let (mut env, w, policy) = covered();
    let event = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    // burn the NFT: Burn(amount 1)
    let mint = policy_mint_pda(&policy);
    let mut data = vec![8u8];
    data.extend_from_slice(&1u64.to_le_bytes());
    let metas = vec![
        (ata22(&key(&w), &mint), false, true),
        (mint, false, true),
        (key(&w), true, false),
    ];
    env.send_ix(anchor_spl::token_2022::ID, data, metas, &[&w])
        .unwrap();
    assert_rejected(env.claim(&w, policy, event), "NotPolicyHolder");
}

#[test]
fn zero_and_oversized_terms_are_rejected() {
    let (mut env, w, _) = covered();
    assert_rejected(env.buy(&w, 2, MUZAFFARPUR, 0, USDC), "InvalidTerms");
    assert_rejected(env.buy(&w, 3, MUZAFFARPUR, 366, USDC), "InvalidTerms");
    assert_rejected(env.buy(&w, 4, 0, 10, USDC), "InvalidTerms");
}

#[test]
fn stranger_cannot_close_a_policy() {
    let (mut env, _, policy) = covered();
    let end = env.read::<Policy>(&policy).end_ts;
    env.warp(end + 7 * DAY);
    let other = env.funded(0);
    env.expire(&other, policy).unwrap();
    assert!(
        env.close_policy(&other, policy)
            .unwrap_err()
            .contains("ConstraintHasOne")
    );
}

#[test]
fn only_pool_authority_sets_display() {
    let (mut env, w, _) = covered();
    assert!(
        env.set_display(&w, "https://evil.example", [1; 32])
            .unwrap_err()
            .contains("ConstraintHasOne")
    );
}

#[test]
fn expired_policy_cannot_claim() {
    // Expiry released the policy's exposure, so a late payout would be unbacked.
    let (mut env, w, policy) = covered();
    let event = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    let end = env.read::<Policy>(&policy).end_ts;
    env.warp(end + 7 * DAY);
    env.expire(&w, policy).unwrap();
    assert_rejected(env.claim(&w, policy, event), "PolicyNotActive");
}

#[test]
fn closing_and_rebuying_the_same_policy_cannot_claim_an_event_twice() {
    let mut env = Env::with_pool(true, 10_000 * USDC);
    let w = env.funded(100 * USDC);
    let policy = env.buy(&w, 1, KAPURTHALA, 2, 20 * USDC).unwrap();
    let mut r = report(KAPURTHALA, START + 60, START + 60 + 2 * DAY);
    r.replay = true;
    let event = env.confirm(r);
    env.claim(&w, policy, event).unwrap();
    env.close_policy(&w, policy).unwrap();
    // same nonce: the same policy address, inside the same event's window
    assert_eq!(env.buy(&w, 1, KAPURTHALA, 2, 20 * USDC).unwrap(), policy);
    let e = env.claim(&w, policy, event).unwrap_err();
    assert!(e.contains("already in use"), "second payout must fail: {e}");
}

#[test]
fn lp_cannot_withdraw_from_another_lps_position() {
    let (mut env, _lp) = Env::with_lp(1_000 * USDC);
    let mallory = env.funded(0);
    assert_rejected(env.withdraw(&mallory, 1), "AccountNotInitialized");
    assert_eq!(env.balance_of(&mallory), 0);
}

#[test]
fn replaced_issuer_loses_its_rights() {
    let mut env = Env::new();
    let (old, new) = (env.funded(100 * USDC), env.funded(100 * USDC));
    let authority = env.authority.insecure_clone();
    env.set_issuer(&authority, key(&old)).unwrap();
    env.set_issuer(&authority, key(&new)).unwrap();
    let worker = Pubkey::new_unique();
    env.token_account(ata(&worker, &env.mint), &worker, 0);
    let cover = (MUZAFFARPUR, 30, 50 * USDC);
    assert_rejected(
        env.buy_for(&old, worker, cover, ([1; 32], 30 * USDC)),
        "NotIssuer",
    );
    assert_rejected(env.refund(&old, worker, [2; 32], 1), "NotIssuer");
    env.buy_for(&new, worker, cover, ([1; 32], 30 * USDC))
        .unwrap();
}
