//! Wrappers for cover bought on a worker's behalf, and a soulbound check shared by the NFT tests.

use anchor_spl::associated_token;
use anchor_spl::token::ID as TOKEN_PROGRAM;
use anchor_spl::token_2022::ID as TOKEN_2022;
use siope::{CoverTerms, PaidCover, PremiumRefund, accounts, instruction as ixn};

use super::*;

impl Env {
    pub fn set_issuer(&mut self, signer: &Keypair, issuer: Pubkey) -> Result<(), String> {
        let a = accounts::SetIssuer {
            authority: key(signer),
            pool: self.pool,
            pool_issuer: issuer_pda(&self.pool),
            system_program: SYSTEM,
        };
        self.send(a, ixn::SetIssuer { issuer }, &[signer])
    }

    /// The issuer buys `days` x `daily` cover in `district` for `holder`, paid from its escrow ATA.
    pub fn buy_for(
        &mut self,
        issuer: &Keypair,
        holder: Pubkey,
        (district, days, daily): (u32, u16, u64),
        (reference, paid): ([u8; 32], u64),
    ) -> Result<Pubkey, String> {
        let nonce = u64::from_le_bytes(reference[..8].try_into().unwrap());
        let policy = policy_pda(&self.pool, &holder, nonce);
        let policy_mint = policy_mint_pda(&policy);
        let i = key(issuer);
        let a = accounts::BuyPolicyFor {
            issuer: i,
            pool_issuer: issuer_pda(&self.pool),
            pool: self.pool,
            holder,
            receipt: premium_pda(&reference),
            policy,
            policy_mint,
            holder_nft: ata22(&holder, &policy_mint),
            district_risk: risk_pda(&self.pool, district),
            mint: self.mint,
            escrow: ata(&i, &self.mint),
            vault: ata(&self.pool, &self.mint),
            token_program: TOKEN_PROGRAM,
            token_2022_program: TOKEN_2022,
            associated_token_program: associated_token::ID,
            system_program: SYSTEM,
        };
        let cover = CoverTerms {
            nonce,
            district_code: district,
            state_code: 10,
            days,
            daily_cover: daily,
        };
        let order = PaidCover {
            cover,
            reference,
            paid,
        };
        self.send(a, ixn::BuyPolicyFor { order }, &[issuer])
            .map(|_| policy)
    }

    /// The issuer returns `amount` of a worker's payment `reference` to the worker's tUSDC ATA.
    pub fn refund(
        &mut self,
        issuer: &Keypair,
        holder: Pubkey,
        reference: [u8; 32],
        amount: u64,
    ) -> Result<(), String> {
        let to = ata(&holder, &self.mint);
        self.refund_to(issuer, holder, to, reference, amount)
    }

    pub fn refund_to(
        &mut self,
        issuer: &Keypair,
        holder: Pubkey,
        holder_token: Pubkey,
        reference: [u8; 32],
        amount: u64,
    ) -> Result<(), String> {
        let i = key(issuer);
        let a = accounts::RefundPremium {
            issuer: i,
            pool_issuer: issuer_pda(&self.pool),
            pool: self.pool,
            holder,
            receipt: premium_pda(&reference),
            escrow: ata(&i, &self.mint),
            holder_token,
            mint: self.mint,
            token_program: TOKEN_PROGRAM,
            system_program: SYSTEM,
        };
        let refund = PremiumRefund { reference, amount };
        self.send(a, ixn::RefundPremium { refund }, &[issuer])
    }

    /// `owner` tries to move its policy NFT to a fresh wallet (ATA create, then TransferChecked).
    pub fn try_transfer_nft(&mut self, owner: &Keypair, policy: Pubkey) -> Result<(), String> {
        let mint = policy_mint_pda(&policy);
        let buyer = self.funded(0);
        let (from, to) = (ata22(&key(owner), &mint), ata22(&key(&buyer), &mint));
        let create = vec![
            (key(&buyer), true, true),
            (to, false, true),
            (key(&buyer), false, false),
            (mint, false, false),
            (SYSTEM, false, false),
            (TOKEN_2022, false, false),
        ];
        self.send_ix(associated_token::ID, vec![1], create, &[&buyer])?;
        // TransferChecked(amount 1, decimals 0)
        let mut data = vec![12u8];
        data.extend_from_slice(&1u64.to_le_bytes());
        data.push(0);
        let metas = vec![
            (from, false, true),
            (mint, false, false),
            (to, false, true),
            (key(owner), true, false),
        ];
        self.send_ix(TOKEN_2022, data, metas, &[owner])
    }
}

/// Transfer attempts on a soulbound policy NFT must fail in Token-2022 itself.
pub fn assert_soulbound(r: Result<(), String>) {
    let e = r.unwrap_err();
    assert!(
        e.contains("Transfer is disabled for this mint"),
        "transfer must fail: {e}"
    );
}
