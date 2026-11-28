//! `buy_policy` and `expire_policy`.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};
use anchor_spl::token_2022::Token2022;

use super::policy_nft::{CloseNftAccounts, NftAccounts, close_policy_nft, mint_policy_nft};
use super::{pay_into_pool, rule};
use crate::error::SiopeError;
use crate::rules;
use crate::state::{
    DistrictRisk, POLICY_MINT_SEED, POLICY_SEED, Policy, PolicyStatus, Pool, RISK_SEED, now,
};

pub const MAX_POLICY_DAYS: u16 = 365;

#[derive(Accounts)]
#[instruction(nonce: u64, district_code: u32)]
pub struct BuyPolicy<'info> {
    #[account(mut)]
    pub holder: Signer<'info>,
    #[account(mut, has_one = mint)]
    pub pool: Account<'info, Pool>,
    #[account(
        init,
        payer = holder,
        space = 8 + Policy::INIT_SPACE,
        seeds = [POLICY_SEED, pool.key().as_ref(), holder.key().as_ref(), &nonce.to_le_bytes()],
        bump,
    )]
    pub policy: Box<Account<'info, Policy>>,
    /// CHECK: created in the handler as the policy's Token-2022 NFT mint.
    #[account(mut, seeds = [POLICY_MINT_SEED, policy.key().as_ref()], bump)]
    pub policy_mint: UncheckedAccount<'info>,
    /// CHECK: the holder's Token-2022 ATA for `policy_mint`; the ATA program checks the address.
    #[account(mut)]
    pub holder_nft: UncheckedAccount<'info>,
    pub mint: Box<Account<'info, Mint>>,
    #[account(mut, token::mint = mint, token::authority = holder)]
    pub holder_token: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = pool, associated_token::token_program = token_program)]
    pub vault: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub token_2022_program: Program<'info, Token2022>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
    /// CHECK: this district's DistrictRisk PDA (seeds checked). Empty until the pool authority
    /// prices the district; it is last so clients built for the old account list still line up.
    #[account(seeds = [RISK_SEED, pool.key().as_ref(), &district_code.to_le_bytes()], bump)]
    pub district_risk: UncheckedAccount<'info>,
}

impl BuyPolicy<'_> {
    pub fn apply(
        &mut self,
        nonce: u64,
        area: (u32, u8),
        days: u16,
        daily_cover: u64,
        bumps: (u8, u8),
    ) -> Result<()> {
        let (bump, mint_bump) = bumps;
        let (district_code, state_code) = area;
        let terms = CoverTerms {
            nonce,
            district_code,
            state_code,
            days,
            daily_cover,
        };
        let holder = self.holder.key();
        let premium = book_policy(
            &mut self.pool,
            &self.district_risk,
            &mut self.policy,
            holder,
            self.policy_mint.key(),
            terms,
            bump,
        )?;
        pay_into_pool(
            &self.holder_token,
            &self.holder,
            &self.vault,
            &self.mint,
            &self.token_program,
            premium,
        )?;
        let nft = NftAccounts {
            payer: &self.holder.to_account_info(),
            holder: &self.holder.to_account_info(),
            pool: &self.pool,
            policy_key: self.policy.key(),
            mint: &self.policy_mint.to_account_info(),
            mint_bump,
            holder_nft: &self.holder_nft.to_account_info(),
            token_2022: &self.token_2022_program.to_account_info(),
            associated_token_program: &self.associated_token_program.to_account_info(),
            system_program: &self.system_program.to_account_info(),
        };
        mint_policy_nft(nft, &self.policy)
    }
}

/// What a buyer asks for: the policy PDA nonce, the district and the cover.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct CoverTerms {
    pub nonce: u64,
    pub district_code: u32,
    pub state_code: u8,
    pub days: u16,
    pub daily_cover: u64,
}

/// Checks the terms, prices them at the district rate, books liquidity and exposure, and fills
/// the policy for `holder`. Returns the premium; the caller moves it and mints the NFT.
pub fn book_policy(
    pool: &mut Account<Pool>,
    risk: &UncheckedAccount,
    policy: &mut Account<Policy>,
    holder: Pubkey,
    policy_mint: Pubkey,
    c: CoverTerms,
    bump: u8,
) -> Result<u64> {
    require!(
        c.daily_cover > 0 && c.district_code > 0 && c.state_code > 0,
        SiopeError::InvalidTerms
    );
    require!(
        (1..=MAX_POLICY_DAYS).contains(&c.days),
        SiopeError::InvalidTerms
    );
    let t = pool.terms;
    let cover = rule(rules::max_payout(c.daily_cover, c.days))?;
    let bps = rules::district_premium_bps(district_bps(risk)?, t.premium_bps);
    let premium = rule(rules::premium(c.daily_cover, c.days, bps))?;
    require!(premium > 0, SiopeError::ZeroAmount);
    // The premium joins liquidity first: it backs this cover too.
    let liquidity = pool
        .total_liquidity
        .checked_add(premium)
        .ok_or(SiopeError::Overflow)?;
    let exposure = rule(rules::check_exposure(
        liquidity,
        pool.total_exposure,
        cover,
        t.max_exposure_bps,
    ))?;
    pool.total_liquidity = liquidity;
    pool.total_exposure = exposure;
    pool.policy_count += 1;

    let start_ts = now()?
        .checked_add(t.waiting_secs)
        .ok_or(SiopeError::Overflow)?;
    let end_ts = start_ts
        .checked_add(c.days as i64 * rules::DAY)
        .ok_or(SiopeError::Overflow)?;
    policy.set_inner(Policy {
        pool: pool.key(),
        holder,
        nonce: c.nonce,
        serial: pool.policy_count,
        district_code: c.district_code,
        state_code: c.state_code,
        mint: policy_mint,
        daily_cover: c.daily_cover,
        days: c.days,
        start_ts,
        end_ts,
        paid_days: 0,
        status: PolicyStatus::Active,
        bump,
    });
    Ok(premium)
}

/// The district's premium rate if the pool authority has set one (the PDA exists and is ours).
fn district_bps(risk: &UncheckedAccount) -> Result<Option<u16>> {
    if risk.owner != &crate::ID || risk.data_is_empty() {
        return Ok(None);
    }
    let data = risk.try_borrow_data()?;
    Ok(Some(
        DistrictRisk::try_deserialize(&mut &data[..])?.premium_bps,
    ))
}

#[derive(Accounts)]
pub struct ExpirePolicy<'info> {
    #[account(mut)]
    pub pool: Account<'info, Pool>,
    #[account(mut, has_one = pool)]
    pub policy: Account<'info, Policy>,
}

impl ExpirePolicy<'_> {
    pub fn apply(&mut self) -> Result<()> {
        let policy = &mut self.policy;
        require!(
            policy.status == PolicyStatus::Active,
            SiopeError::PolicyNotActive
        );
        let closes = policy
            .end_ts
            .checked_add(self.pool.terms.claim_grace_secs)
            .ok_or(SiopeError::Overflow)?;
        require!(now()? >= closes, SiopeError::PolicyStillOpen);
        let open = policy.open_exposure()?;
        self.pool.total_exposure = self.pool.total_exposure.saturating_sub(open);
        policy.status = PolicyStatus::Expired;
        Ok(())
    }
}

/// `close_policy`: once a policy is expired or fully paid, the holder burns its NFT and gets back
/// the rent of the NFT mint, their NFT account and the policy account.
#[derive(Accounts)]
pub struct ClosePolicy<'info> {
    #[account(mut)]
    pub holder: Signer<'info>,
    pub pool: Box<Account<'info, Pool>>,
    #[account(mut, close = holder, has_one = pool, has_one = holder, has_one = mint)]
    pub policy: Box<Account<'info, Policy>>,
    /// CHECK: the policy's NFT mint (`has_one = mint`); Token-2022 checks it on burn and close.
    #[account(mut)]
    pub mint: UncheckedAccount<'info>,
    /// CHECK: the holder's NFT account; Token-2022 checks owner and mint on burn.
    #[account(mut)]
    pub holder_nft: UncheckedAccount<'info>,
    pub token_2022_program: Program<'info, Token2022>,
}

impl ClosePolicy<'_> {
    pub fn apply(&mut self) -> Result<()> {
        let p = &self.policy;
        let done = p.status == PolicyStatus::Expired || p.paid_days >= p.days;
        require!(done, SiopeError::PolicyStillOpen);
        close_policy_nft(CloseNftAccounts {
            holder: &self.holder.to_account_info(),
            pool: &self.pool,
            mint: &self.mint.to_account_info(),
            holder_nft: &self.holder_nft.to_account_info(),
            token_2022: &self.token_2022_program.to_account_info(),
        })
    }
}
