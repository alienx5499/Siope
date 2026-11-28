// PDAs and token accounts, derived the same way as the program.
import { getAddressEncoder, getProgramDerivedAddress, getU32Encoder, getI64Encoder, type Address } from "@solana/kit";
import { findAssociatedTokenPda, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { SIOPE_PROGRAM_ADDRESS } from "@siope/client";

export const TOKEN_2022_PROGRAM_ADDRESS = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb" as Address;
const enc = getAddressEncoder();
const text = (s: string) => new TextEncoder().encode(s);

async function pda(seeds: Uint8Array[]): Promise<Address> {
  const [address] = await getProgramDerivedAddress({ programAddress: SIOPE_PROGRAM_ADDRESS, seeds });
  return address;
}

export const poolPda = (authority: Address, id: number) => pda([text("pool"), enc.encode(authority) as Uint8Array, Uint8Array.of(id)]);
export const faucetPda = () => pda([text("faucet")]);
export const policyMintPda = (policy: Address) => pda([text("policy_mint"), enc.encode(policy) as Uint8Array]);
export const receiptPda = (policy: Address, event: Address) =>
  pda([text("claim"), enc.encode(policy) as Uint8Array, enc.encode(event) as Uint8Array]);
export const eventPda = (pool: Address, district: number, startTs: number) =>
  pda([
    text("event"),
    enc.encode(pool) as Uint8Array,
    getU32Encoder().encode(district) as Uint8Array,
    getI64Encoder().encode(BigInt(startTs)) as Uint8Array,
  ]);

export async function ata(owner: Address, mint: Address, tokenProgram: Address = TOKEN_PROGRAM_ADDRESS): Promise<Address> {
  const [address] = await findAssociatedTokenPda({ owner, mint, tokenProgram });
  return address;
}
/** One per funding transfer of a sponsored purchase (`buy_policy_for`). */
export const premiumPda = (reference: Uint8Array) => pda([text("premium"), reference]);
