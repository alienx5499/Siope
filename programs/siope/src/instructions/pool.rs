//! `init_pool`: anyone opens a pool with its terms, mint and two attestor keys.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};

use crate::error::SiopeError;
use crate::state::{MINT_DECIMALS, POOL_SEED, Pool, PoolTerms};

pub const MAX_URI_BASE: usize = 80;

#[derive(Accounts)]
#[instruction(pool_id: u8)]
pub struct InitPool<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(
        init,
        payer = authority,
        space = 8 + Pool::INIT_SPACE,
        seeds = [POOL_SEED, authority.key().as_ref(), &[pool_id]],
        bump,
    )]
    pub pool: Account<'info, Pool>,
    #[account(constraint = mint.decimals == MINT_DECIMALS @ SiopeError::WrongDecimals)]
    pub mint: Account<'info, Mint>,
    #[account(
        init,
        payer = authority,
        associated_token::mint = mint,
        associated_token::authority = pool,
        associated_token::token_program = token_program,
    )]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

impl InitPool<'_> {
    pub fn apply(
        &mut self,
        pool_id: u8,
        terms: PoolTerms,
        attestors: [Pubkey; 2],
        uri_base: String,
        bump: u8,
    ) -> Result<()> {
        require!(uri_base.len() <= MAX_URI_BASE, SiopeError::InvalidTerms);
        let t = terms;
        require!(
            t.premium_bps > 0
                && t.max_exposure_bps > 0
                && t.max_days_per_event > 0
                && t.waiting_secs >= 0
                && t.claim_grace_secs >= 0,
            SiopeError::InvalidTerms
        );
        // Only a demo pool may skip the waiting period; a real pool must stop buying after a shutdown starts.
        require!(t.demo || t.waiting_secs > 0, SiopeError::InvalidTerms);
        require!(
            attestors[0] != attestors[1] && attestors.iter().all(|a| *a != Pubkey::default()),
            SiopeError::InvalidAttestors
        );
        self.pool.set_inner(Pool {
            authority: self.authority.key(),
            pool_id,
            mint: self.mint.key(),
            terms,
            attestors,
            total_liquidity: 0,
            total_exposure: 0,
            total_shares: 0,
            policy_count: 0,
            uri_base,
            art_sha256: [0; 32],
            bump,
        });
        Ok(())
    }
}

/// `set_display`: the pool authority sets the app URL and artwork hash used by future policy NFTs.
#[derive(Accounts)]
pub struct SetDisplay<'info> {
    pub authority: Signer<'info>,
    #[account(mut, has_one = authority)]
    pub pool: Account<'info, Pool>,
}

impl SetDisplay<'_> {
    pub fn apply(&mut self, uri_base: String, art_sha256: [u8; 32]) -> Result<()> {
        require!(uri_base.len() <= MAX_URI_BASE, SiopeError::InvalidTerms);
        self.pool.uri_base = uri_base;
        self.pool.art_sha256 = art_sha256;
        Ok(())
    }
}
