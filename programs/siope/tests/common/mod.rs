//! LiteSVM harness: loads the built program, fakes a 6-decimal test USDC mint, wraps each instruction.
#![allow(dead_code)]

mod addresses;
mod issuer;
mod ix;

#[allow(unused_imports)]
pub use issuer::assert_soulbound;
pub use ix::assert_rejected;
use ix::cu_limit;

pub use addresses::*;

use anchor_lang::{AccountDeserialize, InstructionData, ToAccountMetas};
use anchor_spl::token::ID as TOKEN_PROGRAM;
use litesvm::LiteSVM;
use siope::EventReport;
use siope::state::*;
use solana_account::Account;
use solana_address::Address;
use solana_clock::Clock;
use solana_instruction::{AccountMeta, Instruction};
pub use solana_keypair::Keypair;
use solana_signer::Signer;
use solana_transaction::Transaction;
use std::path::Path;
use std::time::SystemTime;

pub use anchor_lang::prelude::Pubkey;

pub const START: i64 = 1_790_000_000;
pub const DAY: i64 = 86_400;
pub const HOUR: i64 = 3_600;
pub const USDC: u64 = 1_000_000;
/// LGD district codes: Muzaffarpur (Bihar), Kapurthala (Punjab).
pub const MUZAFFARPUR: u32 = 208;
pub const KAPURTHALA: u32 = 35;
const SO: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/../../target/deploy/siope.so");
const SRC: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/src");
const SYSTEM: Pubkey = anchor_lang::system_program::ID;

pub fn terms(demo: bool) -> PoolTerms {
    PoolTerms {
        premium_bps: 200,
        max_exposure_bps: 8_000,
        max_days_per_event: 3,
        waiting_secs: if demo { 0 } else { 3 * DAY },
        claim_grace_secs: 7 * DAY,
        demo,
    }
}

pub struct Env {
    pub svm: LiteSVM,
    pub mint: Pubkey,
    pub authority: Keypair,
    pub attestors: [Keypair; 2],
    pub pool: Pubkey,
}

fn addr(p: &Pubkey) -> Address {
    Address::new_from_array(p.to_bytes())
}

pub fn key(k: &Keypair) -> Pubkey {
    Pubkey::new_from_array(k.pubkey().to_bytes())
}

pub const FAUCET_SUPPLY: u64 = 1_500_000_000 * USDC;

fn newest(dir: &Path) -> SystemTime {
    std::fs::read_dir(dir)
        .expect("source directory")
        .map(|e| e.expect("entry").path())
        .map(|p| {
            if p.is_dir() {
                newest(&p)
            } else {
                p.metadata().unwrap().modified().unwrap()
            }
        })
        .max()
        .unwrap_or(SystemTime::UNIX_EPOCH)
}

/// Tests run the built .so, so a source edit without `anchor build` would test old code.
fn assert_fresh_build() {
    let so = Path::new(SO);
    assert!(so.exists(), "build first: anchor build");
    assert!(
        so.metadata().unwrap().modified().unwrap() >= newest(Path::new(SRC)),
        "target/deploy/siope.so is older than src/: run anchor build first"
    );
}

pub fn report(district: u32, start: i64, end: i64) -> EventReport {
    EventReport {
        district_code: district,
        start_ts: start,
        end_ts: end,
        evidence_hash: [7u8; 32],
        source_url_hash: [9u8; 32],
        replay: false,
    }
}

impl Env {
    /// A real (non-demo) pool with 10,000 test USDC of liquidity from one LP.
    pub fn new() -> Self {
        Self::with_pool(false, 10_000 * USDC)
    }

    pub fn with_pool(demo: bool, liquidity: u64) -> Self {
        let mut env = Self::bare();
        env.init_pool(terms(demo)).unwrap();
        if liquidity > 0 {
            let lp = env.funded(liquidity);
            env.deposit(&lp, liquidity).unwrap();
        }
        env
    }

    /// An empty real pool plus one LP who deposited `amount`.
    pub fn with_lp(amount: u64) -> (Self, Keypair) {
        let mut env = Self::with_pool(false, 0);
        let lp = env.funded(amount);
        env.deposit(&lp, amount).unwrap();
        (env, lp)
    }

    pub fn bare() -> Self {
        assert_fresh_build();
        let mut svm = LiteSVM::new();
        svm.add_program_from_file(addr(&siope::ID), SO).unwrap();
        let authority = Keypair::new();
        let pool = pool_pda(&key(&authority), 0);
        let mut env = Env {
            svm,
            mint: Pubkey::new_unique(),
            authority,
            attestors: [Keypair::new(), Keypair::new()],
            pool,
        };
        env.warp(START);
        env.put_mint(env.mint, None);
        let f = faucet_pda();
        env.token_account(ata(&f, &env.mint), &f, FAUCET_SUPPLY);
        for k in [
            key(&env.authority),
            key(&env.attestors[0]),
            key(&env.attestors[1]),
        ] {
            env.airdrop(&k);
        }
        env
    }

    pub fn put_mint(&mut self, at: Pubkey, authority: Option<Pubkey>) {
        let mut mint = vec![0u8; 82];
        if let Some(a) = authority {
            mint[0] = 1;
            mint[4..36].copy_from_slice(a.as_ref());
        }
        mint[44] = 6;
        mint[45] = 1;
        self.put_owned(at, mint, TOKEN_PROGRAM);
    }

    pub fn airdrop(&mut self, k: &Pubkey) {
        self.svm.airdrop(&addr(k), 10_000_000_000).unwrap();
    }

    /// A signer with SOL and `amount` test USDC in its ATA.
    pub fn funded(&mut self, amount: u64) -> Keypair {
        let kp = Keypair::new();
        let owner = key(&kp);
        self.airdrop(&owner);
        self.token_account(ata(&owner, &self.mint), &owner, amount);
        kp
    }

    pub fn token_account(&mut self, at: Pubkey, owner: &Pubkey, amount: u64) {
        let mut data = vec![0u8; 165];
        data[..32].copy_from_slice(self.mint.as_ref());
        data[32..64].copy_from_slice(owner.as_ref());
        data[64..72].copy_from_slice(&amount.to_le_bytes());
        data[108] = 1;
        self.put_owned(at, data, TOKEN_PROGRAM);
    }

    pub fn account(&self, at: &Pubkey) -> Option<Account> {
        self.svm.get_account(&addr(at))
    }

    /// Sends a raw instruction (for calls straight to the token programs).
    pub fn send_ix(
        &mut self,
        program: Pubkey,
        data: Vec<u8>,
        metas: Vec<(Pubkey, bool, bool)>,
        signers: &[&Keypair],
    ) -> Result<(), String> {
        let metas = metas
            .into_iter()
            .map(|(k, s, w)| AccountMeta {
                pubkey: addr(&k),
                is_signer: s,
                is_writable: w,
            })
            .collect();
        self.submit(
            &[Instruction::new_with_bytes(addr(&program), &data, metas)],
            signers,
        )
    }

    fn submit(&mut self, ixs: &[Instruction], signers: &[&Keypair]) -> Result<(), String> {
        let tx = Transaction::new_signed_with_payer(
            ixs,
            Some(&signers[0].pubkey()),
            signers,
            self.svm.latest_blockhash(),
        );
        let result = self.svm.send_transaction(tx);
        self.svm.expire_blockhash();
        result
            .map(|_| ())
            .map_err(|f| format!("{:?}\n{}", f.err, f.meta.logs.join("\n")))
    }

    fn put_owned(&mut self, at: Pubkey, data: Vec<u8>, owner: Pubkey) {
        let lamports = self.svm.minimum_balance_for_rent_exemption(data.len());
        let account = Account {
            lamports,
            data,
            owner: addr(&owner),
            executable: false,
            rent_epoch: 0,
        };
        self.svm.set_account(addr(&at), account).unwrap();
    }

    pub fn warp(&mut self, unix: i64) {
        let mut clock: Clock = self.svm.get_sysvar();
        clock.unix_timestamp = unix;
        self.svm.set_sysvar(&clock);
    }

    pub fn now(&self) -> i64 {
        self.svm.get_sysvar::<Clock>().unix_timestamp
    }

    pub fn balance(&self, at: &Pubkey) -> u64 {
        self.svm.get_account(&addr(at)).map_or(0, |a| {
            u64::from_le_bytes(a.data[64..72].try_into().unwrap())
        })
    }

    pub fn balance_of(&self, owner: &Keypair) -> u64 {
        self.balance(&ata(&key(owner), &self.mint))
    }

    pub fn read<T: AccountDeserialize>(&self, at: &Pubkey) -> T {
        let account = self.svm.get_account(&addr(at)).expect("account");
        T::try_deserialize(&mut account.data.as_slice()).unwrap()
    }

    pub fn pool(&self) -> Pool {
        self.read(&self.pool)
    }

    pub fn send(
        &mut self,
        accounts: impl ToAccountMetas,
        data: impl InstructionData,
        signers: &[&Keypair],
    ) -> Result<(), String> {
        let metas = accounts
            .to_account_metas(None)
            .into_iter()
            .map(|m| AccountMeta {
                pubkey: addr(&m.pubkey),
                is_signer: m.is_signer,
                is_writable: m.is_writable,
            })
            .collect();
        let ix = Instruction::new_with_bytes(addr(&siope::ID), &data.data(), metas);
        self.submit(&[cu_limit(), ix], signers)
    }
}

/// A real pool with one worker holding 30 days of 50 tUSDC a day cover in Muzaffarpur.
pub fn covered() -> (Env, Keypair, Pubkey) {
    let mut env = Env::new();
    let w = env.funded(100 * USDC);
    let policy = env.buy(&w, 1, MUZAFFARPUR, 30, 50 * USDC).unwrap();
    (env, w, policy)
}
