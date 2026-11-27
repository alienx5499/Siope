// Instructions a wallet signs: faucet, LP deposit, buy cover. Shared by the app and the scripts.
import type { Address, TransactionSigner } from "@solana/kit";
import {
  findPolicyPda,
  getBuyPolicyInstructionAsync,
  getDepositLiquidityInstructionAsync,
  getFaucetInstructionAsync,
  getWithdrawLiquidityInstructionAsync,
} from "@siope/client";
import type { BuyRequest } from "@siope/core/flows/interfaces";
import { TOKEN_2022_PROGRAM_ADDRESS, ata, policyMintPda } from "./addresses";

export type PoolRef = { pool: Address; mint: Address };

export async function faucetIx(user: TransactionSigner, mint: Address) {
  return getFaucetInstructionAsync({ user, mint });
}

export async function depositIx(lp: TransactionSigner, ref: PoolRef, amount: bigint) {
  return getDepositLiquidityInstructionAsync({ lp, ...ref, lpToken: await ata(lp.address, ref.mint), amount });
}

export async function withdrawIx(lp: TransactionSigner, ref: PoolRef, shares: bigint) {
  return getWithdrawLiquidityInstructionAsync({ lp, ...ref, lpToken: await ata(lp.address, ref.mint), shares });
}

/** A fresh nonce per purchase: the policy PDA is (pool, holder, nonce). */
export function newNonce(): bigint {
  return BigInt(Date.now());
}

export async function buyIx(holder: TransactionSigner, ref: PoolRef, req: Omit<BuyRequest, "holder">, nonce: bigint) {
  const [policy] = await findPolicyPda({ pool: ref.pool, holder: holder.address, nonce });
  const instruction = await getBuyPolicyInstructionAsync({
    holder,
    pool: ref.pool,
    mint: ref.mint,
    policy,
    holderToken: await ata(holder.address, ref.mint),
    holderNft: await ata(holder.address, await policyMintPda(policy), TOKEN_2022_PROGRAM_ADDRESS),
    nonce,
    districtCode: req.districtCode,
    stateCode: req.stateCode,
    days: req.days,
    dailyCover: req.dailyCover,
  });
  return { instruction, policy };
}
