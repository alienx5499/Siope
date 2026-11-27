//! `set_district_risk`: the pool authority prices one district from the shutdown dataset.

use anchor_lang::prelude::*;

use super::rule;
use crate::error::SiopeError;
use crate::rules;
use crate::state::{DistrictRisk, Pool, RISK_SEED, now};

#[derive(Accounts)]
#[instruction(district_code: u32)]
pub struct SetDistrictRisk<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(has_one = authority)]
    pub pool: Account<'info, Pool>,
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + DistrictRisk::INIT_SPACE,
        seeds = [RISK_SEED, pool.key().as_ref(), &district_code.to_le_bytes()],
        bump,
    )]
    pub district_risk: Account<'info, DistrictRisk>,
    pub system_program: Program<'info, System>,
}

impl SetDistrictRisk<'_> {
    pub fn apply(&mut self, district_code: u32, premium_bps: u16, bump: u8) -> Result<()> {
        require!(district_code > 0, SiopeError::InvalidTerms);
        let premium_bps = rule(rules::check_premium_bps(premium_bps))?;
        self.district_risk.set_inner(DistrictRisk {
            pool: self.pool.key(),
            district_code,
            premium_bps,
            updated_at: now()?,
            bump,
        });
        Ok(())
    }
}
