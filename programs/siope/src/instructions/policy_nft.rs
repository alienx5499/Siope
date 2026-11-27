//! Mints the soulbound policy NFT: a Token-2022 mint with the NonTransferable and on-mint
//! metadata extensions, supply fixed at 1, held by the worker. Non-transferable because cover
//! must stay with the worker it protects; policies cannot be traded.

use anchor_lang::prelude::*;
use anchor_lang::system_program::{CreateAccount, create_account};
use anchor_spl::associated_token::{Create, create};
use anchor_spl::token_2022::spl_token_2022::extension::ExtensionType;
use anchor_spl::token_2022::spl_token_2022::instruction::AuthorityType;
use anchor_spl::token_2022::spl_token_2022::state::Mint as MintState;
use anchor_spl::token_2022::{
    Burn, CloseAccount, InitializeMint2, MintTo, SetAuthority, burn, close_account,
    initialize_mint2, mint_to, set_authority,
};
use anchor_spl::token_2022_extensions::spl_token_metadata_interface::state::{
    Field, TokenMetadata,
};
use anchor_spl::token_2022_extensions::{
    MetadataPointerInitialize, MintCloseAuthorityInitialize, NonTransferableMintInitialize,
    TokenMetadataInitialize, TokenMetadataUpdateField, metadata_pointer_initialize,
    mint_close_authority_initialize, non_transferable_mint_initialize, token_metadata_initialize,
    token_metadata_update_field,
};

use crate::state::{POLICY_MINT_SEED, Policy, Pool};

pub struct NftAccounts<'a, 'info> {
    pub payer: &'a AccountInfo<'info>,
    pub holder: &'a AccountInfo<'info>,
    pub pool: &'a Account<'info, Pool>,
    pub policy_key: Pubkey,
    pub mint: &'a AccountInfo<'info>,
    pub mint_bump: u8,
    pub holder_nft: &'a AccountInfo<'info>,
    pub token_2022: &'a AccountInfo<'info>,
    pub associated_token_program: &'a AccountInfo<'info>,
    pub system_program: &'a AccountInfo<'info>,
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn fields(policy: &Policy, policy_key: &Pubkey, art_sha256: &[u8; 32]) -> Vec<(String, String)> {
    vec![
        ("serial".into(), policy.serial.to_string()),
        ("district_lgd".into(), policy.district_code.to_string()),
        ("state_lgd".into(), policy.state_code.to_string()),
        (
            "window_unix".into(),
            format!("{}-{}", policy.start_ts, policy.end_ts),
        ),
        (
            "daily_cover_tusdc".into(),
            format!("{}", policy.daily_cover / 1_000_000),
        ),
        ("policy".into(), policy_key.to_string()),
        ("art_sha256".into(), hex(art_sha256)),
        ("network".into(), "devnet, test USDC, no value".into()),
    ]
}

pub fn mint_policy_nft(a: NftAccounts<'_, '_>, policy: &Policy) -> Result<()> {
    let meta = TokenMetadata {
        name: format!("Siope Policy No. {:06}", policy.serial),
        symbol: "SIOPE".to_string(),
        uri: format!(
            "{}/api/policy/{}/metadata.json",
            a.pool.uri_base, a.policy_key
        ),
        additional_metadata: fields(policy, &a.policy_key, &a.pool.art_sha256),
        ..Default::default()
    };
    create_policy_mint(&a, meta.tlv_size_of()?)?;
    a.pool.with_signer(|signer| {
        write_metadata(&a, meta, signer)?;
        issue_to_holder(&a, signer)
    })
}

/// Allocates the mint with NonTransferable, MetadataPointer (to itself) and MintCloseAuthority (the pool).
fn create_policy_mint(a: &NftAccounts<'_, '_>, metadata_len: usize) -> Result<()> {
    let tp = a.token_2022.key();
    let pool = a.pool.key();
    let mint_seeds: &[&[u8]] = &[POLICY_MINT_SEED, a.policy_key.as_ref(), &[a.mint_bump]];
    let space = ExtensionType::try_calculate_account_len::<MintState>(&[
        ExtensionType::NonTransferable,
        ExtensionType::MetadataPointer,
        ExtensionType::MintCloseAuthority,
    ])?;
    // Fund the metadata up front: Token-2022 reallocs the mint as fields are written.
    let lamports = Rent::get()?.minimum_balance(space + metadata_len);
    let create = CreateAccount {
        from: a.payer.clone(),
        to: a.mint.clone(),
    };
    create_account(
        CpiContext::new_with_signer(a.system_program.key(), create, &[mint_seeds]),
        lamports,
        space as u64,
        &tp,
    )?;
    let (program, mint) = (a.token_2022.clone(), a.mint.clone());
    non_transferable_mint_initialize(CpiContext::new(
        tp,
        NonTransferableMintInitialize {
            token_program_id: program.clone(),
            mint: mint.clone(),
        },
    ))?;
    metadata_pointer_initialize(
        CpiContext::new(
            tp,
            MetadataPointerInitialize {
                token_program_id: program.clone(),
                mint: mint.clone(),
            },
        ),
        Some(pool),
        Some(a.mint.key()),
    )?;
    // The pool can close the mint after the policy ends, returning its rent to the holder.
    mint_close_authority_initialize(
        CpiContext::new(
            tp,
            MintCloseAuthorityInitialize {
                token_program_id: program,
                mint: mint.clone(),
            },
        ),
        Some(&pool),
    )?;
    initialize_mint2(
        CpiContext::new(tp, InitializeMint2 { mint }),
        0,
        &pool,
        None,
    )
}

fn write_metadata(a: &NftAccounts<'_, '_>, meta: TokenMetadata, signer: &[&[&[u8]]]) -> Result<()> {
    let tp = a.token_2022.key();
    let pool = a.pool.to_account_info();
    let init = TokenMetadataInitialize {
        program_id: a.token_2022.clone(),
        metadata: a.mint.clone(),
        update_authority: pool.clone(),
        mint_authority: pool.clone(),
        mint: a.mint.clone(),
    };
    token_metadata_initialize(
        CpiContext::new_with_signer(tp, init, signer),
        meta.name,
        meta.symbol,
        meta.uri,
    )?;
    for (k, v) in meta.additional_metadata {
        let update = TokenMetadataUpdateField {
            program_id: a.token_2022.clone(),
            metadata: a.mint.clone(),
            update_authority: pool.clone(),
        };
        token_metadata_update_field(
            CpiContext::new_with_signer(tp, update, signer),
            Field::Key(k),
            v,
        )?;
    }
    Ok(())
}

/// Creates the holder's Token-2022 account, mints the single NFT, then revokes minting for good.
fn issue_to_holder(a: &NftAccounts<'_, '_>, signer: &[&[&[u8]]]) -> Result<()> {
    let tp = a.token_2022.key();
    let pool = a.pool.to_account_info();
    let ata = Create {
        payer: a.payer.clone(),
        associated_token: a.holder_nft.clone(),
        authority: a.holder.clone(),
        mint: a.mint.clone(),
        system_program: a.system_program.clone(),
        token_program: a.token_2022.clone(),
    };
    create(CpiContext::new(a.associated_token_program.key(), ata))?;
    let mint_one = MintTo {
        mint: a.mint.clone(),
        to: a.holder_nft.clone(),
        authority: pool.clone(),
    };
    mint_to(CpiContext::new_with_signer(tp, mint_one, signer), 1)?;
    let revoke = SetAuthority {
        current_authority: pool,
        account_or_mint: a.mint.clone(),
    };
    set_authority(
        CpiContext::new_with_signer(tp, revoke, signer),
        AuthorityType::MintTokens,
        None,
    )
}

pub struct CloseNftAccounts<'a, 'info> {
    pub holder: &'a AccountInfo<'info>,
    pub pool: &'a Account<'info, Pool>,
    pub mint: &'a AccountInfo<'info>,
    pub holder_nft: &'a AccountInfo<'info>,
    pub token_2022: &'a AccountInfo<'info>,
}

/// Burns the holder's policy NFT, closes their token account and the mint; all rent goes to the holder.
pub fn close_policy_nft(a: CloseNftAccounts<'_, '_>) -> Result<()> {
    let tp = a.token_2022.key();
    let pool = a.pool;
    burn(
        CpiContext::new(
            tp,
            Burn {
                mint: a.mint.clone(),
                from: a.holder_nft.clone(),
                authority: a.holder.clone(),
            },
        ),
        1,
    )?;
    close_account(CpiContext::new(
        tp,
        CloseAccount {
            account: a.holder_nft.clone(),
            destination: a.holder.clone(),
            authority: a.holder.clone(),
        },
    ))?;
    let close_mint = CloseAccount {
        account: a.mint.clone(),
        destination: a.holder.clone(),
        authority: pool.to_account_info(),
    };
    pool.with_signer(|signer| close_account(CpiContext::new_with_signer(tp, close_mint, signer)))
}
