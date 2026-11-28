//! `faucet`: sends 10,000 test USDC from the faucet's pre-minted supply, once per wallet per 24 h.
//! The test mint's authority is revoked at setup, so the supply is fixed and has no value.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::error::SiopeError;
use crate::rules;
use crate::state::{FAUCET_CLAIM_SEED, FAUCET_SEED, FaucetClaim, now};

pub const FAUCET_AMOUNT: u64 = 10_000 * 1_000_000;

#[derive(Accounts)]
pub struct Faucet<'info> {
    #[account(mut)]
    pub user: Signer<'info>,
    pub mint: Box<Account<'info, Mint>>,
    /// CHECK: PDA that owns the faucet supply; signs transfers only.
    #[account(seeds = [FAUCET_SEED], bump)]
    pub faucet: UncheckedAccount<'info>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = faucet, associated_token::token_program = token_program)]
    pub faucet_token: Box<Account<'info, TokenAccount>>,
    #[account(
        init_if_needed,
        payer = user,
        space = 8 + FaucetClaim::INIT_SPACE,
        seeds = [FAUCET_CLAIM_SEED, user.key().as_ref()],
        bump,
    )]
    pub claim: Account<'info, FaucetClaim>,
    #[account(
        init_if_needed,
        payer = user,
        associated_token::mint = mint,
        associated_token::authority = user,
        associated_token::token_program = token_program,
    )]
    pub user_token: Box<Account<'info, TokenAccount>>,
    pub token_program: Program<'info, Token>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub system_program: Program<'info, System>,
}

impl Faucet<'_> {
    pub fn apply(&mut self, bumps: (u8, u8)) -> Result<()> {
        let (faucet_bump, claim_bump) = bumps;
        let t = now()?;
        let c = &mut self.claim;
        let last = (c.user != Pubkey::default()).then_some(c.last_claim);
        require!(rules::faucet_ready(last, t), SiopeError::FaucetCooldown);
        c.user = self.user.key();
        c.last_claim = t;
        c.bump = claim_bump;
        let accounts = TransferChecked {
            from: self.faucet_token.to_account_info(),
            mint: self.mint.to_account_info(),
            to: self.user_token.to_account_info(),
            authority: self.faucet.to_account_info(),
        };
        let seeds: &[&[u8]] = &[FAUCET_SEED, &[faucet_bump]];
        token::transfer_checked(
            CpiContext::new_with_signer(self.token_program.key(), accounts, &[seeds]),
            FAUCET_AMOUNT,
            self.mint.decimals,
        )
    }
}
