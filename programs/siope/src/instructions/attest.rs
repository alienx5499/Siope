//! `attest_event`: each pool attestor signs the same evidence; at quorum the event is confirmed.

use anchor_lang::prelude::*;

use crate::error::SiopeError;
use crate::rules;
use crate::state::{EVENT_SEED, Event, Pool, QUORUM};

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, Debug)]
pub struct EventReport {
    pub district_code: u32,
    pub start_ts: i64,
    pub end_ts: i64,
    pub evidence_hash: [u8; 32],
    pub source_url_hash: [u8; 32],
    pub replay: bool,
}

#[derive(Accounts)]
#[instruction(report: EventReport)]
pub struct AttestEvent<'info> {
    #[account(mut)]
    pub attestor: Signer<'info>,
    pub pool: Account<'info, Pool>,
    #[account(
        init_if_needed,
        payer = attestor,
        space = 8 + Event::INIT_SPACE,
        seeds = [EVENT_SEED, pool.key().as_ref(), &report.district_code.to_le_bytes(), &report.start_ts.to_le_bytes()],
        bump,
    )]
    pub event: Account<'info, Event>,
    pub system_program: Program<'info, System>,
}

impl AttestEvent<'_> {
    pub fn apply(&mut self, r: EventReport, bump: u8) -> Result<()> {
        let index = self
            .pool
            .attestors
            .iter()
            .position(|a| *a == self.attestor.key())
            .ok_or(SiopeError::NotAttestor)?;
        require!(
            r.end_ts > r.start_ts && r.district_code > 0,
            SiopeError::InvalidTerms
        );
        require!(
            !r.replay || self.pool.terms.demo,
            SiopeError::ReplayNotAllowed
        );

        let ev = &mut self.event;
        if ev.attestations == 0 {
            ev.set_inner(Event {
                pool: self.pool.key(),
                district_code: r.district_code,
                start_ts: r.start_ts,
                end_ts: r.end_ts,
                evidence_hash: r.evidence_hash,
                source_url_hash: r.source_url_hash,
                replay: r.replay,
                attestations: 0,
                confirmed: false,
                bump,
            });
        } else {
            let same = ev.end_ts == r.end_ts
                && ev.evidence_hash == r.evidence_hash
                && ev.source_url_hash == r.source_url_hash
                && ev.replay == r.replay;
            require!(same, SiopeError::EvidenceMismatch);
        }
        let bit = rules::attestor_bit(index);
        require!(ev.attestations & bit == 0, SiopeError::AlreadyAttested);
        ev.attestations |= bit;
        ev.confirmed = ev.attestations.count_ones() >= QUORUM as u32;
        Ok(())
    }
}
