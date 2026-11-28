//! Upgrade rehearsal: state written by the binary deployed on devnet today must stay readable and
//! usable after `solana program deploy` swaps in the new build, and every new instruction must work
//! next to it. `bun run program:upgrade --dry-run` dumps the devnet binary to
//! target/deploy/siope-devnet.so and runs this test; without that file the test is skipped.

mod common;
use common::*;
use siope::state::{ClaimReceipt, Event, LpPosition, Policy, PolicyStatus, PremiumReceipt};
use std::path::Path;

const DEVNET_SO: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../target/deploy/siope-devnet.so"
);

#[test]
fn devnet_state_survives_the_upgrade_and_new_flows_work() {
    if !Path::new(DEVNET_SO).exists() {
        eprintln!("skipped: run `bun run program:upgrade --dry-run` to dump the devnet binary");
        return;
    }
    // Before: the devnet binary opens a pool, takes an LP, sells a policy, pays one claim, starts
    // a second event with one attestation, and serves the faucet.
    let mut env = Env::bare_on(DEVNET_SO);
    env.init_pool(terms(false)).unwrap();
    let lp = env.funded(10_000 * USDC);
    env.deposit(&lp, 10_000 * USDC).unwrap();
    let w = env.funded(100 * USDC);
    let old = env.buy(&w, 1, MUZAFFARPUR, 30, 50 * USDC).unwrap();
    let paid = env.confirm(report(MUZAFFARPUR, START + 4 * DAY, START + 5 * DAY));
    env.claim(&w, old, paid).unwrap();
    let half = report(MUZAFFARPUR, START + 10 * DAY, START + 11 * DAY);
    let a0 = env.attestors[0].insecure_clone();
    let pending = env.attest_as(&a0, half).unwrap();
    let tap = env.funded(0);
    env.faucet(&tap).unwrap();
    let before = env.pool();
    let authority = env.authority.insecure_clone();
    let r = env.set_risk(&authority, KAPURTHALA, 450);
    assert_rejected(r, "InstructionFallbackNotFound"); // proves the old binary is running

    env.upgrade_to_built();

    // Old accounts deserialize with the new layouts and hold the same values.
    let pool = env.pool();
    assert_eq!(
        (
            pool.total_liquidity,
            pool.total_exposure,
            pool.total_shares,
            pool.policy_count
        ),
        (
            before.total_liquidity,
            before.total_exposure,
            before.total_shares,
            1
        )
    );
    assert_eq!(pool.uri_base, before.uri_base);
    let p: Policy = env.read(&old);
    assert_eq!(
        (p.holder, p.paid_days, p.status),
        (key(&w), 1, PolicyStatus::Active)
    );
    assert_eq!(
        env.read::<LpPosition>(&lp_pda(&env.pool, &key(&lp))).shares,
        10_000 * USDC
    );
    assert_eq!(
        env.read::<ClaimReceipt>(&claim_pda(&old, &paid)).amount,
        50 * USDC
    );
    assert_eq!(env.read::<Event>(&pending).attestations, 1);

    // Old state keeps working: the second attestor confirms, the old policy claims, replay and
    // the faucet cooldown still hold.
    let a1 = env.attestors[1].insecure_clone();
    env.attest_as(&a1, half).unwrap();
    env.claim(&w, old, pending).unwrap();
    assert!(
        env.claim(&w, old, paid)
            .unwrap_err()
            .contains("already in use")
    );
    assert_rejected(env.faucet(&tap), "FaucetCooldown");
    env.warp(START + DAY);
    env.faucet(&tap).unwrap();

    // New flows on the old pool: district rate, issuer purchase with receipt, refund.
    env.set_risk(&authority, KAPURTHALA, 450).unwrap();
    let w2 = env.funded(100 * USDC);
    env.buy(&w2, 1, KAPURTHALA, 10, 10 * USDC).unwrap();
    assert_eq!(
        env.balance_of(&w2),
        100 * USDC - 4_500_000,
        "450 bps of 100 cover"
    );
    let issuer = env.funded(100 * USDC);
    env.set_issuer(&authority, key(&issuer)).unwrap();
    let worker = Pubkey::new_unique();
    env.token_account(ata(&worker, &env.mint), &worker, 0);
    let issued = env
        .buy_for(
            &issuer,
            worker,
            (MUZAFFARPUR, 30, 50 * USDC),
            ([1; 32], 30 * USDC),
        )
        .unwrap();
    assert_eq!(
        env.read::<PremiumReceipt>(&premium_pda(&[1; 32])).policy,
        issued
    );
    env.refund(&issuer, worker, [2; 32], 30 * USDC).unwrap();
    assert_eq!(env.balance(&ata(&worker, &env.mint)), 30 * USDC);

    // The old policy expires, frees its exposure and closes; the LP exits with the premiums.
    let end = env.read::<Policy>(&old).end_ts;
    env.warp(end + 7 * DAY);
    env.expire(&w, old).unwrap();
    env.close_policy(&w, old).unwrap();
    assert!(env.account(&old).is_none_or(|a| a.lamports == 0));
    let free = env.pool().total_liquidity - env.pool().total_exposure;
    assert!(free > 0);
}
