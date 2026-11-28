//! `refund_premium`: a worker paid the issuer for cover the program then refused (pool at its
//! exposure cap, bad terms, a quote the district rate has moved past). The issuer sends the payment
//! back from its escrow. The receipt PDA is the same one `buy_policy_for` uses, so a payment is
//! either spent on one policy or refunded once, never both.

use anchor_lang::prelude::*;
use anchor_spl::token::{Mint, Token, TokenAccount};

use super::transfer_from_signer;
use crate::error::SiopeError;
use crate::state::{ISSUER_SEED, PREMIUM_SEED, Pool, PoolIssuer, PremiumReceipt, now};

/// Which payment to return and how much of it the issuer saw arrive.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct PremiumRefund {
    /// sha256 of the worker's payment signature, as in `PaidCover`.
    pub reference: [u8; 32],
    pub amount: u64,
}

#[derive(Accounts)]
#[instruction(refund: PremiumRefund)]
pub struct RefundPremium<'info> {
    #[account(mut)]
    pub issuer: Signer<'info>,
    #[account(seeds = [ISSUER_SEED, pool.key().as_ref()], bump = pool_issuer.bump, has_one = pool, has_one = issuer @ SiopeError::NotIssuer)]
    pub pool_issuer: Box<Account<'info, PoolIssuer>>,
    #[account(has_one = mint)]
    pub pool: Box<Account<'info, Pool>>,
    /// CHECK: the worker's wallet; `holder_token` must belong to it.
    pub holder: UncheckedAccount<'info>,
    #[account(
        init,
        payer = issuer,
        space = 8 + PremiumReceipt::INIT_SPACE,
        seeds = [PREMIUM_SEED, refund.reference.as_ref()],
        bump,
    )]
    pub receipt: Box<Account<'info, PremiumReceipt>>,
    #[account(mut, token::mint = mint, token::authority = issuer)]
    pub escrow: Box<Account<'info, TokenAccount>>,
    #[account(mut, token::mint = mint, token::authority = holder)]
    pub holder_token: Box<Account<'info, TokenAccount>>,
    pub mint: Box<Account<'info, Mint>>,
    pub token_program: Program<'info, Token>,
    pub system_program: Program<'info, System>,
}

impl RefundPremium<'_> {
    pub fn apply(&mut self, r: PremiumRefund) -> Result<()> {
        require!(r.reference != [0u8; 32], SiopeError::InvalidTerms);
        require!(r.amount > 0, SiopeError::ZeroAmount);
        self.receipt.set_inner(PremiumReceipt {
            pool: self.pool.key(),
            holder: self.holder.key(),
            policy: Pubkey::default(),
            reference: r.reference,
            amount: r.amount,
            paid_at: now()?,
            refunded: true,
        });
        transfer_from_signer(
            &self.escrow,
            &self.issuer,
            &self.holder_token,
            &self.mint,
            &self.token_program,
            r.amount,
        )
    }
}
