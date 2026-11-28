//! Cover for a worker whose wallet cannot sign program calls (a Pollar-managed wallet).
//! The worker sends the premium to the pool's issuer in a plain token transfer; the issuer then
//! calls `buy_policy_for`, which books the same cover as `buy_policy` but for `holder`, takes the
//! premium out of the issuer's escrow account and mints the soulbound NFT into `holder`'s wallet.

use anchor_lang::prelude::*;
use anchor_spl::associated_token::AssociatedToken;
use anchor_spl::token::{Mint, Token, TokenAccount};
use anchor_spl::token_2022::Token2022;

use super::policy::{CoverTerms, book_policy};
use super::policy_nft::{NftAccounts, mint_policy_nft};
use super::transfer_from_signer;
use crate::error::SiopeError;
use crate::state::{
    ISSUER_SEED, POLICY_MINT_SEED, POLICY_SEED, PREMIUM_SEED, Policy, Pool, PoolIssuer,
    PremiumReceipt, RISK_SEED, now,
};

#[derive(Accounts)]
pub struct SetIssuer<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,
    #[account(has_one = authority)]
    pub pool: Account<'info, Pool>,
    #[account(
        init_if_needed,
        payer = authority,
        space = 8 + PoolIssuer::INIT_SPACE,
        seeds = [ISSUER_SEED, pool.key().as_ref()],
        bump,
    )]
    pub pool_issuer: Account<'info, PoolIssuer>,
    pub system_program: Program<'info, System>,
}

impl SetIssuer<'_> {
    pub fn apply(&mut self, issuer: Pubkey, bump: u8) -> Result<()> {
        self.pool_issuer.set_inner(PoolIssuer {
            pool: self.pool.key(),
            issuer,
            bump,
        });
        Ok(())
    }
}

/// A cover purchase funded by a token transfer the worker already made to the issuer.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct PaidCover {
    pub cover: CoverTerms,
    /// sha256 of the funding transfer's signature: each transfer buys one policy, once.
    pub reference: [u8; 32],
    /// What the worker sent, as checked by the issuer; must equal the premium.
    pub paid: u64,
}

#[derive(Accounts)]
#[instruction(order: PaidCover)]
pub struct BuyPolicyFor<'info> {
    /// Pays rent and fees, and owns the escrow the worker's premium arrived in.
    #[account(mut)]
    pub issuer: Signer<'info>,
    #[account(seeds = [ISSUER_SEED, pool.key().as_ref()], bump = pool_issuer.bump, has_one = pool, has_one = issuer @ SiopeError::NotIssuer)]
    pub pool_issuer: Box<Account<'info, PoolIssuer>>,
    #[account(mut, has_one = mint)]
    pub pool: Box<Account<'info, Pool>>,
    /// CHECK: the worker's wallet. It never signs; the policy, its NFT and every payout are keyed on it.
    pub holder: UncheckedAccount<'info>,
    #[account(
        init,
        payer = issuer,
        space = 8 + PremiumReceipt::INIT_SPACE,
        seeds = [PREMIUM_SEED, order.reference.as_ref()],
        bump,
    )]
    pub receipt: Box<Account<'info, PremiumReceipt>>,
    // jscpd:ignore-start (same policy accounts as BuyPolicy; Anchor needs them in each account list)
    #[account(
        init,
        payer = issuer,
        space = 8 + Policy::INIT_SPACE,
        seeds = [POLICY_SEED, pool.key().as_ref(), holder.key().as_ref(), &order.cover.nonce.to_le_bytes()],
        bump,
    )]
    pub policy: Box<Account<'info, Policy>>,
    /// CHECK: created in the handler as the policy's Token-2022 NFT mint.
    #[account(mut, seeds = [POLICY_MINT_SEED, policy.key().as_ref()], bump)]
    pub policy_mint: UncheckedAccount<'info>,
    /// CHECK: `holder`'s Token-2022 ATA for `policy_mint`; the ATA program checks the address.
    #[account(mut)]
    pub holder_nft: UncheckedAccount<'info>,
    // jscpd:ignore-end
    /// CHECK: this district's DistrictRisk PDA (seeds checked), empty until priced.
    #[account(seeds = [RISK_SEED, pool.key().as_ref(), &order.cover.district_code.to_le_bytes()], bump)]
    pub district_risk: UncheckedAccount<'info>,
    /// The issuer's tUSDC account the worker's premium arrived in.
    #[account(mut, token::mint = mint, token::authority = issuer)]
    pub escrow: Box<Account<'info, TokenAccount>>,
    #[account(mut, associated_token::mint = mint, associated_token::authority = pool, associated_token::token_program = token_program)]
    pub vault: Box<Account<'info, TokenAccount>>,
    pub mint: Box<Account<'info, Mint>>,
    pub system_program: Program<'info, System>,
    pub associated_token_program: Program<'info, AssociatedToken>,
    pub token_2022_program: Program<'info, Token2022>,
    pub token_program: Program<'info, Token>,
}

impl BuyPolicyFor<'_> {
    pub fn apply(&mut self, order: PaidCover, bumps: (u8, u8)) -> Result<()> {
        let (bump, mint_bump) = bumps;
        require!(order.reference != [0u8; 32], SiopeError::InvalidTerms);
        let holder = self.holder.key();
        let premium = book_policy(
            &mut self.pool,
            &self.district_risk,
            &mut self.policy,
            holder,
            self.policy_mint.key(),
            order.cover,
            bump,
        )?;
        require!(order.paid == premium, SiopeError::PremiumMismatch);
        self.receipt.set_inner(PremiumReceipt {
            pool: self.pool.key(),
            holder,
            policy: self.policy.key(),
            reference: order.reference,
            amount: premium,
            paid_at: now()?,
            refunded: false,
        });
        transfer_from_signer(
            &self.escrow,
            &self.issuer,
            &self.vault,
            &self.mint,
            &self.token_program,
            premium,
        )?;
        let issuer = self.issuer.to_account_info();
        let holder = self.holder.to_account_info();
        mint_policy_nft(
            // the issuer pays the rent; the NFT is the worker's
            NftAccounts {
                system_program: &self.system_program.to_account_info(),
                associated_token_program: &self.associated_token_program.to_account_info(),
                token_2022: &self.token_2022_program.to_account_info(),
                payer: &issuer,
                holder: &holder,
                holder_nft: &self.holder_nft.to_account_info(),
                mint: &self.policy_mint.to_account_info(),
                mint_bump,
                pool: &self.pool,
                policy_key: self.policy.key(),
            },
            &self.policy,
        )
    }
}
