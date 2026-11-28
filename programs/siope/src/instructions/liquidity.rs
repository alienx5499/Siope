//! `deposit_liquidity` / `withdraw_liquidity`: LPs back the cover and earn the premiums.

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use super::{pay_from_pool, rule, transfer_from_signer};
use crate::error::SiopeError;
use crate::rules;
use crate::state::{LP_SEED, LpPosition, Pool};

// jscpd:ignore-start (deposit and withdraw need separate Anchor account lists; a shared nested
// struct would change the IDL and every client for no behaviour gain)
#[derive(Accounts)]
pub struct DepositLiquidity<'info> {
    #[account(mut)]
    pub lp: Signer<'info>,
    #[account(mut, has_one = mint)]
    pub pool: Account<'info, Pool>,
    #[account(
        init_if_needed,
        payer = lp,
        space = 8 + LpPosition::INIT_SPACE,
        seeds = [LP_SEED, pool.key().as_ref(), lp.key().as_ref()],
        bump,
    )]
    pub position: Account<'info, LpPosition>,
    pub mint: Account<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = lp)]
    pub lp_token: Account<'info, TokenAccount>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = pool, associated_token::token_program = token_program)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

impl DepositLiquidity<'_> {
    pub fn apply(&mut self, amount: u64, bump: u8) -> Result<()> {
        require!(amount > 0, SiopeError::ZeroAmount);
        let pool = &mut self.pool;
        let shares = rule(rules::shares_for_deposit(
            amount,
            pool.total_liquidity,
            pool.total_shares,
        ))?;
        require!(shares > 0, SiopeError::ZeroAmount);
        pool.total_liquidity = pool
            .total_liquidity
            .checked_add(amount)
            .ok_or(SiopeError::Overflow)?;
        pool.total_shares = pool
            .total_shares
            .checked_add(shares)
            .ok_or(SiopeError::Overflow)?;
        let pos = &mut self.position;
        pos.pool = pool.key();
        pos.owner = self.lp.key();
        pos.shares = pos.shares.checked_add(shares).ok_or(SiopeError::Overflow)?;
        pos.bump = bump;
        transfer_from_signer(
            &self.lp_token,
            &self.lp,
            &self.vault,
            &self.mint,
            &self.token_program,
            amount,
        )
    }
}

#[derive(Accounts)]
pub struct WithdrawLiquidity<'info> {
    pub lp: Signer<'info>,
    #[account(mut, has_one = mint)]
    pub pool: Account<'info, Pool>,
    #[account(
        mut,
        seeds = [LP_SEED, pool.key().as_ref(), lp.key().as_ref()],
        bump = position.bump,
    )]
    pub position: Account<'info, LpPosition>,
    pub mint: Account<'info, Mint>,
    #[account(mut, token::mint = mint, token::authority = lp)]
    pub lp_token: Account<'info, TokenAccount>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = pool, associated_token::token_program = token_program)]
    pub vault: Account<'info, TokenAccount>,
    pub token_program: Program<'info, Token>,
}
// jscpd:ignore-end

impl WithdrawLiquidity<'_> {
    pub fn apply(&mut self, shares: u64) -> Result<()> {
        require!(shares > 0, SiopeError::ZeroAmount);
        require!(
            shares <= self.position.shares,
            SiopeError::InsufficientShares
        );
        let pool = &mut self.pool;
        let amount = rule(rules::withdraw_amount(
            shares,
            pool.total_liquidity,
            pool.total_shares,
            pool.total_exposure,
        ))?;
        // withdraw_amount bounds amount by liquidity and shares by the totals; checked anyway.
        let (liquidity, total_shares, own) = (
            pool.total_liquidity.checked_sub(amount),
            pool.total_shares.checked_sub(shares),
            self.position.shares.checked_sub(shares),
        );
        pool.total_liquidity = liquidity.ok_or(SiopeError::Overflow)?;
        pool.total_shares = total_shares.ok_or(SiopeError::Overflow)?;
        self.position.shares = own.ok_or(SiopeError::Overflow)?;
        pay_from_pool(
            &self.pool,
            &self.vault,
            &self.lp_token,
            &self.mint,
            &self.token_program,
            amount,
        )
    }
}
