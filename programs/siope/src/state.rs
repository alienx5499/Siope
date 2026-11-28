//! Account layouts and PDA seeds.

use anchor_lang::prelude::*;

pub const POOL_SEED: &[u8] = b"pool";
pub const LP_SEED: &[u8] = b"lp";
pub const POLICY_SEED: &[u8] = b"policy";
pub const EVENT_SEED: &[u8] = b"event";
pub const CLAIM_SEED: &[u8] = b"claim";
pub const FAUCET_SEED: &[u8] = b"faucet";
pub const FAUCET_CLAIM_SEED: &[u8] = b"faucet_claim";
pub const POLICY_MINT_SEED: &[u8] = b"policy_mint";
pub const RISK_SEED: &[u8] = b"risk";
pub const ISSUER_SEED: &[u8] = b"issuer";
pub const PREMIUM_SEED: &[u8] = b"premium";
pub const MINT_DECIMALS: u8 = 6;
pub const QUORUM: u8 = 2;

pub fn now() -> Result<i64> {
    Ok(Clock::get()?.unix_timestamp)
}

/// Pool terms set once at `init_pool`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, InitSpace, Debug)]
pub struct PoolTerms {
    /// Premium per covered day, in basis points of the daily cover.
    pub premium_bps: u16,
    /// Exposure may not exceed this share of liquidity, in basis points.
    pub max_exposure_bps: u16,
    pub max_days_per_event: u16,
    /// Delay between buying cover and the cover window opening. Zero only in a demo pool.
    pub waiting_secs: i64,
    /// After a policy ends, how long claims stay open before exposure is released.
    pub claim_grace_secs: i64,
    /// Demo pools accept time-shifted replays of real past events.
    pub demo: bool,
}

#[account]
#[derive(InitSpace)]
pub struct Pool {
    pub authority: Pubkey,
    pub pool_id: u8,
    pub mint: Pubkey,
    pub terms: PoolTerms,
    pub attestors: [Pubkey; 2],
    pub total_liquidity: u64,
    pub total_exposure: u64,
    pub total_shares: u64,
    pub policy_count: u64,
    /// Base URL of the app that serves policy NFT metadata (`<base>/api/policy/<pda>/metadata.json`).
    #[max_len(80)]
    pub uri_base: String,
    /// sha256 of the master card artwork; every policy NFT carries it so viewers can verify the art.
    pub art_sha256: [u8; 32],
    pub bump: u8,
}

impl Pool {
    /// Runs `f` with the pool PDA's signer seeds, for CPIs the pool authorises.
    pub fn with_signer<R>(&self, f: impl FnOnce(&[&[&[u8]]]) -> R) -> R {
        let id = [self.pool_id];
        let seeds: &[&[u8]] = &[POOL_SEED, self.authority.as_ref(), &id, &[self.bump]];
        f(&[seeds])
    }
}

#[account]
#[derive(InitSpace)]
pub struct LpPosition {
    pub pool: Pubkey,
    pub owner: Pubkey,
    pub shares: u64,
    pub bump: u8,
}

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace, Debug)]
pub enum PolicyStatus {
    Active,
    Expired,
}

#[account]
#[derive(InitSpace)]
pub struct Policy {
    pub pool: Pubkey,
    pub holder: Pubkey,
    pub nonce: u64,
    /// Serial number across the pool, printed on the policy NFT.
    pub serial: u64,
    /// LGD district and state codes.
    pub district_code: u32,
    pub state_code: u8,
    /// Soulbound Token-2022 NFT held by the worker; claims pay whoever holds it.
    pub mint: Pubkey,
    pub daily_cover: u64,
    pub days: u16,
    pub start_ts: i64,
    pub end_ts: i64,
    pub paid_days: u16,
    pub status: PolicyStatus,
    pub bump: u8,
}

impl Policy {
    pub fn open_exposure(&self) -> Result<u64> {
        let left = self.days.saturating_sub(self.paid_days) as u64;
        self.daily_cover
            .checked_mul(left)
            .ok_or_else(|| error!(crate::error::SiopeError::Overflow))
    }
}

#[account]
#[derive(InitSpace)]
pub struct Event {
    pub pool: Pubkey,
    pub district_code: u32,
    pub start_ts: i64,
    pub end_ts: i64,
    /// sha256 of the tracker page snapshot (markdown) the attestors read.
    pub evidence_hash: [u8; 32],
    /// sha256 of the source URL.
    pub source_url_hash: [u8; 32],
    /// A real past event re-run with a shifted window, for demo pools only.
    pub replay: bool,
    pub attestations: u8,
    pub confirmed: bool,
    pub bump: u8,
}

/// Exists once per (policy, event): its `init` is the double-payment guard.
#[account]
#[derive(InitSpace)]
pub struct ClaimReceipt {
    pub policy: Pubkey,
    pub event: Pubkey,
    pub days: u16,
    pub amount: u64,
    pub paid_at: i64,
}

/// Last faucet claim per wallet: one claim per 24 h.
#[account]
#[derive(InitSpace)]
pub struct FaucetClaim {
    pub user: Pubkey,
    pub last_claim: i64,
    pub bump: u8,
}

/// Premium rate for one district in one pool, set by the pool authority from the shutdown dataset.
/// `buy_policy` charges it instead of the pool default once it exists.
#[account]
#[derive(InitSpace)]
pub struct DistrictRisk {
    pub pool: Pubkey,
    pub district_code: u32,
    pub premium_bps: u16,
    pub updated_at: i64,
    pub bump: u8,
}

/// The key allowed to buy cover on a worker's behalf in one pool (`buy_policy_for`), set by the
/// pool authority. A separate account so pools opened before it existed keep their layout.
#[account]
#[derive(InitSpace)]
pub struct PoolIssuer {
    pub pool: Pubkey,
    pub issuer: Pubkey,
    pub bump: u8,
}

/// One per funding transfer: its `init` stops a transfer from paying for two policies, or from
/// being both spent and refunded. A refund leaves `policy` as the default key.
#[account]
#[derive(InitSpace)]
pub struct PremiumReceipt {
    pub pool: Pubkey,
    pub holder: Pubkey,
    pub policy: Pubkey,
    pub reference: [u8; 32],
    pub amount: u64,
    pub paid_at: i64,
    pub refunded: bool,
}
