//! Program errors: one code per broken rule, so clients and tests see which rule fired.

use anchor_lang::prelude::*;

#[error_code]
#[derive(PartialEq, Eq)]
pub enum SiopeError {
    Overflow,
    ZeroAmount,
    #[msg("Mint must have 6 decimals")]
    WrongDecimals,
    InvalidTerms,
    #[msg("Two different attestor keys are required")]
    InvalidAttestors,
    #[msg("New cover would push exposure past the pool's cap")]
    ExposureCapReached,
    #[msg("Withdrawal would leave open cover unbacked")]
    LiquidityLocked,
    InsufficientShares,
    #[msg("Signer is not one of the pool's attestors")]
    NotAttestor,
    AlreadyAttested,
    #[msg("Attestation does not match the evidence already recorded for this event")]
    EvidenceMismatch,
    #[msg("Replays of past events are only allowed in a demo pool")]
    ReplayNotAllowed,
    #[msg("Event has not reached attestor quorum")]
    EventNotConfirmed,
    #[msg("Policy and event are for different districts")]
    DistrictMismatch,
    #[msg("Event does not overlap the policy's cover window (waiting period or expired)")]
    OutsideCoverWindow,
    NothingToPay,
    PolicyNotActive,
    #[msg("Policy cover window and claim grace period have not ended")]
    PolicyStillOpen,
    #[msg("Faucet allows one claim per wallet every 24 hours")]
    FaucetCooldown,
    #[msg("Holder does not hold this policy's NFT")]
    NotPolicyHolder,
    #[msg("Signer is not this pool's issuer")]
    NotIssuer,
    #[msg("Amount paid does not equal the premium for this cover")]
    PremiumMismatch,
}
