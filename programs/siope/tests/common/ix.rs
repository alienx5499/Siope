//! One wrapper per program instruction, built from Anchor's generated account structs.

use anchor_spl::associated_token;
use anchor_spl::token::ID as TOKEN_PROGRAM;
use anchor_spl::token_2022::ID as TOKEN_2022;
use siope::state::*;
use siope::{EventReport, accounts, instruction as ixn};

use super::*;

const SYSTEM: Pubkey = anchor_lang::system_program::ID;

impl Env {
    pub fn init_pool(&mut self, terms: PoolTerms) -> Result<(), String> {
        let attestors = [key(&self.attestors[0]), key(&self.attestors[1])];
        self.init_pool_with(terms, attestors)
    }

    pub fn init_pool_with(
        &mut self,
        terms: PoolTerms,
        attestors: [Pubkey; 2],
    ) -> Result<(), String> {
        let a = accounts::InitPool {
            authority: key(&self.authority),
            pool: self.pool,
            mint: self.mint,
            vault: ata(&self.pool, &self.mint),
            token_program: TOKEN_PROGRAM,
            associated_token_program: associated_token::ID,
            system_program: SYSTEM,
        };
        let auth = self.authority.insecure_clone();
        let uri_base = "https://siope.test".to_string();
        self.send(
            a,
            ixn::InitPool {
                pool_id: 0,
                terms,
                attestors,
                uri_base,
            },
            &[&auth],
        )
    }

    // jscpd:ignore-start (mirrors the two Anchor account lists, which the IDL keeps separate)
    pub fn deposit(&mut self, lp: &Keypair, amount: u64) -> Result<(), String> {
        let l = key(lp);
        let a = accounts::DepositLiquidity {
            lp: l,
            pool: self.pool,
            position: lp_pda(&self.pool, &l),
            mint: self.mint,
            lp_token: ata(&l, &self.mint),
            vault: ata(&self.pool, &self.mint),
            token_program: TOKEN_PROGRAM,
            system_program: SYSTEM,
        };
        self.send(a, ixn::DepositLiquidity { amount }, &[lp])
    }

    pub fn withdraw(&mut self, lp: &Keypair, shares: u64) -> Result<(), String> {
        let l = key(lp);
        let a = accounts::WithdrawLiquidity {
            lp: l,
            pool: self.pool,
            position: lp_pda(&self.pool, &l),
            mint: self.mint,
            lp_token: ata(&l, &self.mint),
            vault: ata(&self.pool, &self.mint),
            token_program: TOKEN_PROGRAM,
        };
        self.send(a, ixn::WithdrawLiquidity { shares }, &[lp])
    }
    // jscpd:ignore-end

    pub fn buy(
        &mut self,
        holder: &Keypair,
        nonce: u64,
        district: u32,
        days: u16,
        daily: u64,
    ) -> Result<Pubkey, String> {
        let risk = risk_pda(&self.pool, district);
        self.buy_with_risk(holder, (nonce, district), days, daily, risk)
    }

    /// `buy` with any account in the district risk slot (attack tests pass someone else's).
    pub fn buy_with_risk(
        &mut self,
        holder: &Keypair,
        (nonce, district): (u64, u32),
        days: u16,
        daily: u64,
        district_risk: Pubkey,
    ) -> Result<Pubkey, String> {
        let h = key(holder);
        let policy = policy_pda(&self.pool, &h, nonce);
        let policy_mint = policy_mint_pda(&policy);
        let a = accounts::BuyPolicy {
            holder: h,
            pool: self.pool,
            policy,
            policy_mint,
            holder_nft: ata22(&h, &policy_mint),
            mint: self.mint,
            holder_token: ata(&h, &self.mint),
            vault: ata(&self.pool, &self.mint),
            token_program: TOKEN_PROGRAM,
            token_2022_program: TOKEN_2022,
            associated_token_program: associated_token::ID,
            system_program: SYSTEM,
            district_risk,
        };
        let data = ixn::BuyPolicy {
            nonce,
            district_code: district,
            state_code: 10,
            days,
            daily_cover: daily,
        };
        self.send(a, data, &[holder]).map(|_| policy)
    }

    pub fn attest_as(&mut self, signer: &Keypair, report: EventReport) -> Result<Pubkey, String> {
        let event = event_pda(&self.pool, report.district_code, report.start_ts);
        let a = accounts::AttestEvent {
            attestor: key(signer),
            pool: self.pool,
            event,
            system_program: SYSTEM,
        };
        self.send(a, ixn::AttestEvent { report }, &[signer])
            .map(|_| event)
    }

    /// Both attestors sign the same report.
    pub fn confirm(&mut self, report: EventReport) -> Pubkey {
        let [a, b] = [
            self.attestors[0].insecure_clone(),
            self.attestors[1].insecure_clone(),
        ];
        self.attest_as(&a, report).unwrap();
        self.attest_as(&b, report).unwrap()
    }

    pub fn claim(
        &mut self,
        cranker: &Keypair,
        policy: Pubkey,
        event: Pubkey,
    ) -> Result<(), String> {
        let holder = self.read::<Policy>(&policy).holder;
        self.claim_for(cranker, policy, event, holder)
    }

    pub fn claim_for(
        &mut self,
        cranker: &Keypair,
        policy: Pubkey,
        event: Pubkey,
        holder: Pubkey,
    ) -> Result<(), String> {
        let a = accounts::Claim {
            cranker: key(cranker),
            pool: self.pool,
            policy,
            event,
            receipt: claim_pda(&policy, &event),
            holder,
            holder_nft: ata22(&holder, &policy_mint_pda(&policy)),
            mint: self.mint,
            vault: ata(&self.pool, &self.mint),
            holder_token: ata(&holder, &self.mint),
            token_program: TOKEN_PROGRAM,
            associated_token_program: associated_token::ID,
            system_program: SYSTEM,
        };
        self.send(a, ixn::Claim {}, &[cranker])
    }

    pub fn expire(&mut self, cranker: &Keypair, policy: Pubkey) -> Result<(), String> {
        let a = accounts::ExpirePolicy {
            pool: self.pool,
            policy,
        };
        self.send(a, ixn::ExpirePolicy {}, &[cranker])
    }

    pub fn set_display(
        &mut self,
        signer: &Keypair,
        uri_base: &str,
        art_sha256: [u8; 32],
    ) -> Result<(), String> {
        let a = accounts::SetDisplay {
            authority: key(signer),
            pool: self.pool,
        };
        self.send(
            a,
            ixn::SetDisplay {
                uri_base: uri_base.into(),
                art_sha256,
            },
            &[signer],
        )
    }

    pub fn set_risk(&mut self, signer: &Keypair, district: u32, bps: u16) -> Result<(), String> {
        let a = accounts::SetDistrictRisk {
            authority: key(signer),
            pool: self.pool,
            district_risk: risk_pda(&self.pool, district),
            system_program: SYSTEM,
        };
        let data = ixn::SetDistrictRisk {
            district_code: district,
            premium_bps: bps,
        };
        self.send(a, data, &[signer])
    }

    pub fn close_policy(&mut self, holder: &Keypair, policy: Pubkey) -> Result<(), String> {
        let h = key(holder);
        let mint = policy_mint_pda(&policy);
        let a = accounts::ClosePolicy {
            holder: h,
            pool: self.pool,
            policy,
            mint,
            holder_nft: ata22(&h, &mint),
            token_2022_program: TOKEN_2022,
        };
        self.send(a, ixn::ClosePolicy {}, &[holder])
    }

    pub fn lamports(&self, at: &Pubkey) -> u64 {
        self.account(at).map_or(0, |a| a.lamports)
    }

    pub fn faucet(&mut self, user: &Keypair) -> Result<(), String> {
        let u = key(user);
        let (mint, f) = (self.mint, faucet_pda());
        let a = accounts::Faucet {
            user: u,
            mint,
            faucet: f,
            faucet_token: ata(&f, &mint),
            claim: faucet_claim_pda(&u),
            user_token: ata(&u, &mint),
            token_program: TOKEN_PROGRAM,
            associated_token_program: associated_token::ID,
            system_program: SYSTEM,
        };
        self.send(a, ixn::Faucet {}, &[user])
    }
}

impl Env {
    /// Second attestor signs a report the first already signed.
    pub fn confirm_second(&mut self, report: EventReport) -> Pubkey {
        let b = self.attestors[1].insecure_clone();
        self.attest_as(&b, report).unwrap()
    }
}

/// buy_policy writes the NFT's metadata field by field; clients raise the limit the same way.
pub const CU_LIMIT: u32 = 400_000;

pub(crate) fn cu_limit() -> Instruction {
    let mut data = vec![2u8];
    data.extend_from_slice(&CU_LIMIT.to_le_bytes());
    let program = Address::from_str_const("ComputeBudget111111111111111111111111111111");
    Instruction::new_with_bytes(program, &data, vec![])
}

/// Asserts the transaction failed with exactly the Anchor or program error named `code`.
pub fn assert_rejected<T>(result: Result<T, String>, code: &str) {
    let exact = format!("Error Code: {code}. Error Number:");
    match result {
        Ok(_) => panic!("expected rejection with {code}, but it succeeded"),
        Err(logs) => assert!(logs.contains(&exact), "expected {code}, got:\n{logs}"),
    }
}
