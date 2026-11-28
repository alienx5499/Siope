// One-time setup: the fixed-supply test mint, pools, and their display settings.
import { generateKeyPairSigner, type Address, type KeyPairSigner } from "@solana/kit";
import { getCreateAccountInstruction } from "@solana-program/system";
import {
  AuthorityType,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintSize,
  getMintToInstruction,
  getSetAuthorityInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { getInitPoolInstructionAsync, getSetDisplayInstruction, getSetDistrictRiskInstructionAsync, getSetIssuerInstructionAsync, type PoolTermsArgs } from "@siope/client";
import { ata, faucetPda, poolPda } from "./addresses";
import { createMetadataIx, type TokenMetadata } from "./metadata";
import type { Connection } from "./rpc";

/** 1.5 billion tUSDC to the faucet, 10 million to the deployer to seed pool liquidity. 6 decimals. */
export const FAUCET_SUPPLY = 1_500_000_000n * 1_000_000n;
export const SEED_SUPPLY = 10_000_000n * 1_000_000n;

/** Creates the tUSDC mint, adds wallet metadata (optional), mints the fixed supply, then revokes minting for good. */
export async function createTestMint(conn: Connection, payer: KeyPairSigner, metadata?: TokenMetadata): Promise<Address> {
  const mint = await generateKeyPairSigner();
  const space = BigInt(getMintSize());
  const lamports = await conn.rpc.getMinimumBalanceForRentExemption(space).send();
  await conn.send(payer, [
    getCreateAccountInstruction({ payer, newAccount: mint, lamports, space, programAddress: TOKEN_PROGRAM_ADDRESS }),
    getInitializeMint2Instruction({ mint: mint.address, decimals: 6, mintAuthority: payer.address, freezeAuthority: null }),
    // Metaplex needs the mint authority to sign, so this must land before the revoke below.
    ...(metadata ? [await createMetadataIx(mint.address, payer, metadata)] : []),
  ]);
  const faucet = await faucetPda();
  const faucetToken = await ata(faucet, mint.address);
  await conn.send(payer, [
    await getCreateAssociatedTokenIdempotentInstructionAsync({ payer, owner: faucet, mint: mint.address }),
    await getCreateAssociatedTokenIdempotentInstructionAsync({ payer, owner: payer.address, mint: mint.address }),
    getMintToInstruction({ mint: mint.address, token: faucetToken, mintAuthority: payer, amount: FAUCET_SUPPLY }),
    getMintToInstruction({ mint: mint.address, token: await ata(payer.address, mint.address), mintAuthority: payer, amount: SEED_SUPPLY }),
    getSetAuthorityInstruction({ owned: mint.address, owner: payer, authorityType: AuthorityType.MintTokens, newAuthority: null }),
  ]);
  return mint.address;
}

export type PoolSetup = { id: number; terms: PoolTermsArgs; attestors: [Address, Address]; uriBase: string };

export async function initPool(conn: Connection, authority: KeyPairSigner, mint: Address, p: PoolSetup): Promise<string> {
  const ix = await getInitPoolInstructionAsync({
    authority,
    pool: await poolPda(authority.address, p.id),
    mint,
    poolId: p.id,
    terms: p.terms,
    attestors: p.attestors,
    uriBase: p.uriBase,
  });
  return conn.send(authority, [ix]);
}

export async function setDisplay(conn: Connection, authority: KeyPairSigner, pool: Address, uriBase: string, artSha256: Uint8Array) {
  return conn.send(authority, [getSetDisplayInstruction({ authority, pool, uriBase, artSha256 })]);
}

/** District rates per transaction, to stay inside the size limit. */
export const RISKS_PER_TX = 8;

/** Prices districts in one pool, RISKS_PER_TX per transaction. */
export async function setDistrictRisks(conn: Connection, authority: KeyPairSigner, pool: Address, rates: { lgd: number; bps: number }[], perTx = RISKS_PER_TX) {
  const sigs: string[] = [];
  for (let i = 0; i < rates.length; i += perTx) {
    const ixs = await Promise.all(
      rates.slice(i, i + perTx).map((r) => getSetDistrictRiskInstructionAsync({ authority, pool, districtCode: r.lgd, premiumBps: r.bps })),
    );
    sigs.push(await conn.send(authority, ixs));
  }
  return sigs;
}

/** Names the issuer on one pool and opens its escrow token account, the address workers pay premiums to. */
export async function setIssuer(conn: Connection, authority: KeyPairSigner, pool: Address, mint: Address, issuer: Address) {
  const set = await getSetIssuerInstructionAsync({ authority, pool, issuer });
  const escrow = await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: authority, owner: issuer, mint });
  return conn.send(authority, [set, escrow]);
}
