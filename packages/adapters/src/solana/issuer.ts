// The pool's issuer key: buys cover for a wallet that paid it the premium (buy_policy_for).
import type { Address, KeyPairSigner } from "@solana/kit";
import {
  fetchMaybeDistrictRisk,
  fetchMaybePremiumReceipt,
  fetchPool,
  findDistrictRiskPda,
  findPolicyPda,
  getBuyPolicyForInstructionAsync,
  getRefundPremiumInstructionAsync,
} from "@siope/client";
import type { CoverIssuer, IssueOrder, IssueOutcome, PaymentReceipt, PremiumRefund } from "@siope/core/flows/interfaces";
import { premium } from "@siope/core/model/cover";
import { nonceOf } from "@siope/core/model/sponsored";
import { TOKEN_2022_PROGRAM_ADDRESS, ata, policyMintPda, premiumPda } from "./addresses";
import { refusalReason } from "./refusal";
import { FIRST_IX, type Connection } from "./rpc";

export class ChainIssuer implements CoverIssuer {
  readonly address: string;
  constructor(
    private readonly conn: Connection,
    private readonly pool: Address,
    readonly mint: Address,
    private readonly signer: KeyPairSigner,
  ) {
    this.address = signer.address;
  }

  async premium(districtCode: number, days: number, dailyCover: bigint): Promise<bigint> {
    const [risk] = await findDistrictRiskPda({ pool: this.pool, districtCode });
    const [pool, priced] = await Promise.all([fetchPool(this.conn.rpc, this.pool), fetchMaybeDistrictRisk(this.conn.rpc, risk)]);
    return premium(dailyCover, days, priced.exists ? priced.data.premiumBps : pool.data.terms.premiumBps);
  }

  async receipt(reference: Uint8Array): Promise<PaymentReceipt | null> {
    const r = await fetchMaybePremiumReceipt(this.conn.rpc, await premiumPda(reference));
    if (!r.exists) return null;
    return { holder: r.data.holder, policy: r.data.refunded ? null : r.data.policy, refunded: r.data.refunded };
  }

  async buyFor(o: IssueOrder): Promise<IssueOutcome> {
    const holder = o.holder as Address;
    const nonce = nonceOf(o.reference);
    const [policy] = await findPolicyPda({ pool: this.pool, holder, nonce });
    const policyMint = await policyMintPda(policy);
    const ix = await getBuyPolicyForInstructionAsync({
      issuer: this.signer,
      pool: this.pool,
      holder,
      receipt: await premiumPda(o.reference),
      policy,
      policyMint,
      holderNft: await ata(holder, policyMint, TOKEN_2022_PROGRAM_ADDRESS),
      districtRisk: (await findDistrictRiskPda({ pool: this.pool, districtCode: o.districtCode }))[0],
      mint: this.mint,
      escrow: await ata(this.signer.address, this.mint),
      cover: { nonce, districtCode: o.districtCode, stateCode: o.stateCode, days: o.days, dailyCover: o.dailyCover },
      reference: o.reference,
      paid: o.paid,
    });
    try {
      return { state: "issued", policy, signature: await this.conn.send(this.signer, [ix]) };
    } catch (e) {
      const reason = refusalReason(e, FIRST_IX);
      if (reason) return { state: "refused", reason };
      throw e;
    }
  }

  async refund(r: PremiumRefund): Promise<string> {
    const holder = r.holder as Address;
    const ix = await getRefundPremiumInstructionAsync({
      issuer: this.signer,
      pool: this.pool,
      holder,
      receipt: await premiumPda(r.reference),
      escrow: await ata(this.signer.address, this.mint),
      holderToken: await ata(holder, this.mint),
      mint: this.mint,
      reference: r.reference,
      amount: r.amount,
    });
    return this.conn.send(this.signer, [ix]);
  }
}
