//! `claim`: permissionless. Anyone can crank it; the money always goes to the policy holder.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};
use anchor_spl::token_interface::TokenAccount as NftAccount;

use super::{pay_from_pool, rule};
use crate::error::SiopeError;
use crate::rules;
use crate::state::{CLAIM_SEED, ClaimReceipt, Event, Policy, PolicyStatus, Pool, now};

#[derive(Accounts)]
pub struct Claim<'info> {
    /// Pays the receipt rent (and the holder's token account if missing).
    #[account(mut)]
    pub cranker: Signer<'info>,
    #[account(mut, has_one = mint)]
    pub pool: Account<'info, Pool>,
    #[account(mut, has_one = pool, has_one = holder)]
    pub policy: Account<'info, Policy>,
    #[account(has_one = pool)]
    pub event: Account<'info, Event>,
    #[account(
        init,
        payer = cranker,
        space = 8 + ClaimReceipt::INIT_SPACE,
        seeds = [CLAIM_SEED, policy.key().as_ref(), event.key().as_ref()],
        bump,
    )]
    pub receipt: Account<'info, ClaimReceipt>,
    /// CHECK: identity only; `has_one = holder` binds it to the policy.
    pub holder: UncheckedAccount<'info>,
    /// The holder must still hold the policy's soulbound NFT.
    #[account(
        token::mint = policy.mint,
        token::authority = holder,
        token::token_program = anchor_spl::token_2022::ID,
        constraint = holder_nft.amount == 1 @ SiopeError::NotPolicyHolder,
    )]
    pub holder_nft: Box<InterfaceAccount<'info, NftAccount>>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = pool, associated_token::token_program = token_program)]
    pub vault: Box<Account<'info, TokenAccount>>,
    #[account(
        init_if_needed,
        payer = cranker,
        associated_token::mint = mint,
        associated_token::authority = holder,
        associated_token::token_program = token_program,
    )]
    pub holder_token: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

impl Claim<'_> {
    pub fn apply(&mut self) -> Result<()> {
        let (ev, policy) = (&self.event, &mut self.policy);
        require!(ev.confirmed, SiopeError::EventNotConfirmed);
        require!(
            policy.status == PolicyStatus::Active,
            SiopeError::PolicyNotActive
        );
        require!(
            ev.district_code == policy.district_code,
            SiopeError::DistrictMismatch
        );
        let overlap = rule(rules::overlap_days(
            ev.start_ts,
            ev.end_ts,
            policy.start_ts,
            policy.end_ts,
        ))?;
        let days = rule(rules::days_to_pay(
            overlap,
            self.pool.terms.max_days_per_event,
            policy.days,
            policy.paid_days,
        ))?;
        let amount = rule(rules::cover_amount(policy.daily_cover, days))?;

        policy.paid_days = policy
            .paid_days
            .checked_add(days)
            .ok_or(SiopeError::Overflow)?;
        let pool = &mut self.pool;
        pool.total_exposure = pool.total_exposure.saturating_sub(amount);
        pool.total_liquidity = pool
            .total_liquidity
            .checked_sub(amount)
            .ok_or(SiopeError::Overflow)?;
        self.receipt.set_inner(ClaimReceipt {
            policy: policy.key(),
            event: ev.key(),
            days,
            amount,
            paid_at: now()?,
        });
        pay_from_pool(
            &self.pool,
            &self.vault,
            &self.holder_token,
            &self.mint,
            &self.token_program,
            amount,
        )
    }
}
