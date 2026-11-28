//! PDAs and token accounts, derived the same way as the program.

use anchor_lang::prelude::Pubkey;
use anchor_spl::associated_token::get_associated_token_address_with_program_id;
use anchor_spl::token::ID as TOKEN_PROGRAM;
use anchor_spl::token_2022::ID as TOKEN_2022;
use siope::state::*;

pub fn ata(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    get_associated_token_address_with_program_id(owner, mint, &TOKEN_PROGRAM)
}

fn pda(seeds: &[&[u8]]) -> Pubkey {
    Pubkey::find_program_address(seeds, &siope::ID).0
}

pub fn pool_pda(authority: &Pubkey, id: u8) -> Pubkey {
    pda(&[POOL_SEED, authority.as_ref(), &[id]])
}
pub fn lp_pda(pool: &Pubkey, lp: &Pubkey) -> Pubkey {
    pda(&[LP_SEED, pool.as_ref(), lp.as_ref()])
}
pub fn policy_pda(pool: &Pubkey, holder: &Pubkey, nonce: u64) -> Pubkey {
    pda(&[
        POLICY_SEED,
        pool.as_ref(),
        holder.as_ref(),
        &nonce.to_le_bytes(),
    ])
}
pub fn event_pda(pool: &Pubkey, district: u32, start: i64) -> Pubkey {
    pda(&[
        EVENT_SEED,
        pool.as_ref(),
        &district.to_le_bytes(),
        &start.to_le_bytes(),
    ])
}
pub fn claim_pda(policy: &Pubkey, event: &Pubkey) -> Pubkey {
    pda(&[CLAIM_SEED, policy.as_ref(), event.as_ref()])
}
pub fn faucet_pda() -> Pubkey {
    pda(&[FAUCET_SEED])
}
pub fn faucet_claim_pda(user: &Pubkey) -> Pubkey {
    pda(&[FAUCET_CLAIM_SEED, user.as_ref()])
}
pub fn policy_mint_pda(policy: &Pubkey) -> Pubkey {
    pda(&[POLICY_MINT_SEED, policy.as_ref()])
}
/// Token-2022 associated token account (policy NFTs).
pub fn ata22(owner: &Pubkey, mint: &Pubkey) -> Pubkey {
    get_associated_token_address_with_program_id(owner, mint, &TOKEN_2022)
}
pub fn risk_pda(pool: &Pubkey, district: u32) -> Pubkey {
    pda(&[RISK_SEED, pool.as_ref(), &district.to_le_bytes()])
}
pub fn issuer_pda(pool: &Pubkey) -> Pubkey {
    pda(&[ISSUER_SEED, pool.as_ref()])
}
pub fn premium_pda(reference: &[u8; 32]) -> Pubkey {
    pda(&[PREMIUM_SEED, reference])
}
