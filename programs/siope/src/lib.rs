//! Siope: a devnet mutual cover pool that pays a worker's day rate when a published order
//! shuts down mobile internet in their district.
#![forbid(unsafe_code)]

use anchor_lang::prelude::*;

pub mod error;
pub mod instructions;
pub mod rules;
pub mod state;

pub use instructions::*;
use state::PoolTerms;

declare_id!("Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh");

#[program]
pub mod siope {
    use super::*;

    pub fn init_pool(
        ctx: Context<InitPool>,
        pool_id: u8,
        terms: PoolTerms,
        attestors: [Pubkey; 2],
        uri_base: String,
    ) -> Result<()> {
        let bump = ctx.bumps.pool;
        ctx.accounts
            .apply(pool_id, terms, attestors, uri_base, bump)
    }

    pub fn set_display(
        ctx: Context<SetDisplay>,
        uri_base: String,
        art_sha256: [u8; 32],
    ) -> Result<()> {
        ctx.accounts.apply(uri_base, art_sha256)
    }

    pub fn set_district_risk(
        ctx: Context<SetDistrictRisk>,
        district_code: u32,
        premium_bps: u16,
    ) -> Result<()> {
        let bump = ctx.bumps.district_risk;
        ctx.accounts.apply(district_code, premium_bps, bump)
    }

    pub fn deposit_liquidity(ctx: Context<DepositLiquidity>, amount: u64) -> Result<()> {
        let bump = ctx.bumps.position;
        ctx.accounts.apply(amount, bump)
    }

    pub fn withdraw_liquidity(ctx: Context<WithdrawLiquidity>, shares: u64) -> Result<()> {
        ctx.accounts.apply(shares)
    }

    pub fn buy_policy(
        ctx: Context<BuyPolicy>,
        nonce: u64,
        district_code: u32,
        state_code: u8,
        days: u16,
        daily_cover: u64,
    ) -> Result<()> {
        let bumps = (ctx.bumps.policy, ctx.bumps.policy_mint);
        ctx.accounts
            .apply(nonce, (district_code, state_code), days, daily_cover, bumps)
    }

    pub fn set_issuer(ctx: Context<SetIssuer>, issuer: Pubkey) -> Result<()> {
        let bump = ctx.bumps.pool_issuer;
        ctx.accounts.apply(issuer, bump)
    }

    pub fn buy_policy_for(ctx: Context<BuyPolicyFor>, order: PaidCover) -> Result<()> {
        let bumps = (ctx.bumps.policy, ctx.bumps.policy_mint);
        ctx.accounts.apply(order, bumps)
    }

    pub fn refund_premium(ctx: Context<RefundPremium>, refund: PremiumRefund) -> Result<()> {
        ctx.accounts.apply(refund)
    }

    pub fn attest_event(ctx: Context<AttestEvent>, report: EventReport) -> Result<()> {
        let bump = ctx.bumps.event;
        ctx.accounts.apply(report, bump)
    }

    pub fn claim(ctx: Context<Claim>) -> Result<()> {
        ctx.accounts.apply()
    }

    pub fn expire_policy(ctx: Context<ExpirePolicy>) -> Result<()> {
        ctx.accounts.apply()
    }

    pub fn close_policy(ctx: Context<ClosePolicy>) -> Result<()> {
        ctx.accounts.apply()
    }

    pub fn faucet(ctx: Context<Faucet>) -> Result<()> {
        let bumps = (ctx.bumps.faucet, ctx.bumps.claim);
        ctx.accounts.apply(bumps)
    }
}
