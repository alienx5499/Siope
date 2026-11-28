// Metaplex Token Metadata `CreateMetadataAccountV3`, built by hand: the official JS client needs Umi, not @solana/kit.
import {
  AccountRole,
  addEncoderSizePrefix,
  getAddressEncoder,
  getBooleanEncoder,
  getProgramDerivedAddress,
  getStructEncoder,
  getU16Encoder,
  getU32Encoder,
  getU8Encoder,
  getUtf8Encoder,
  type Address,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import { SYSTEM_PROGRAM_ADDRESS } from "@solana-program/system";

export const TOKEN_METADATA_PROGRAM_ADDRESS = "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s" as Address;
const SYSVAR_RENT_ADDRESS = "SysvarRent111111111111111111111111111111111" as Address;
const CREATE_METADATA_ACCOUNT_V3 = 33;

export type TokenMetadata = { name: string; symbol: string; uri: string };

export async function metadataPda(mint: Address): Promise<Address> {
  const enc = getAddressEncoder();
  const [address] = await getProgramDerivedAddress({
    programAddress: TOKEN_METADATA_PROGRAM_ADDRESS,
    seeds: ["metadata", enc.encode(TOKEN_METADATA_PROGRAM_ADDRESS), enc.encode(mint)],
  });
  return address;
}

const str = addEncoderSizePrefix(getUtf8Encoder(), getU32Encoder());
const none = getU8Encoder(); // Borsh Option::None is a single 0 byte
const dataEncoder = getStructEncoder([
  ["discriminator", getU8Encoder()],
  ["name", str],
  ["symbol", str],
  ["uri", str],
  ["sellerFeeBasisPoints", getU16Encoder()],
  ["creators", none],
  ["collection", none],
  ["uses", none],
  ["isMutable", getBooleanEncoder()],
  ["collectionDetails", none],
]);

/** Mutable, so the URI can be repointed after the app moves; the mint authority must still exist and sign. */
export async function createMetadataIx(mint: Address, authority: TransactionSigner, meta: TokenMetadata): Promise<Instruction> {
  const signer = (s: TransactionSigner, role: AccountRole) => ({ address: s.address, role, signer: s });
  return {
    programAddress: TOKEN_METADATA_PROGRAM_ADDRESS,
    accounts: [
      { address: await metadataPda(mint), role: AccountRole.WRITABLE },
      { address: mint, role: AccountRole.READONLY },
      signer(authority, AccountRole.READONLY_SIGNER), // mint authority
      signer(authority, AccountRole.WRITABLE_SIGNER), // payer
      signer(authority, AccountRole.READONLY_SIGNER), // update authority
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
      { address: SYSVAR_RENT_ADDRESS, role: AccountRole.READONLY },
    ],
    data: dataEncoder.encode({
      discriminator: CREATE_METADATA_ACCOUNT_V3,
      ...meta,
      sellerFeeBasisPoints: 0,
      creators: 0,
      collection: 0,
      uses: 0,
      isMutable: true,
      collectionDetails: 0,
    }),
  } as Instruction;
}
