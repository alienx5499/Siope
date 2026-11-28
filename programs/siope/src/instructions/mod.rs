//! Instruction handlers: check accounts, apply a rule from `rules`, store, move tokens.

pub mod attest;
pub mod claim;
pub mod faucet;
pub mod issuer;
pub mod liquidity;
pub mod policy;
pub mod policy_nft;
pub mod pool;
pub mod refund;
pub mod risk;

pub use attest::*;
pub use claim::*;
pub use faucet::*;
pub use issuer::*;
pub use liquidity::*;
pub use policy::*;
pub use pool::*;
pub use refund::*;
pub use risk::*;

use anchor_lang::prelude::*;
use anchor_spl::token::{self, Mint, Token, TokenAccount, TransferChecked};

use crate::error::SiopeError;
use crate::state::Pool;

/// Maps a pure-rule error into an Anchor error.
pub fn rule<T>(r: core::result::Result<T, SiopeError>) -> Result<T> {
    r.map_err(Into::into)
}

/// Pays `amount` out of the pool vault, signed by the pool PDA.
pub fn pay_from_pool<'info>(
    pool: &Account<'info, Pool>,
    vault: &Account<'info, TokenAccount>,
    to: &Account<'info, TokenAccount>,
    mint: &Account<'info, Mint>,
    token_program: &Program<'info, Token>,
    amount: u64,
) -> Result<()> {
    let accounts = TransferChecked {
        from: vault.to_account_info(),
        mint: mint.to_account_info(),
        to: to.to_account_info(),
        authority: pool.to_account_info(),
    };
    pool.with_signer(|signer| {
        token::transfer_checked(
            CpiContext::new_with_signer(token_program.key(), accounts, signer),
            amount,
            mint.decimals,
        )
    })
}

/// Moves `amount` from a signer's token account to `to` (the pool vault, or a worker on refund).
pub fn transfer_from_signer<'info>(
    from: &Account<'info, TokenAccount>,
    authority: &Signer<'info>,
    to: &Account<'info, TokenAccount>,
    mint: &Account<'info, Mint>,
    token_program: &Program<'info, Token>,
    amount: u64,
) -> Result<()> {
    let accounts = TransferChecked {
        from: from.to_account_info(),
        mint: mint.to_account_info(),
        to: to.to_account_info(),
        authority: authority.to_account_info(),
    };
    token::transfer_checked(
        CpiContext::new(token_program.key(), accounts),
        amount,
        mint.decimals,
    )
}
