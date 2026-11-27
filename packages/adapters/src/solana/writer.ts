// Attestor and crank transactions. Attestors sign events; anyone can crank a claim.
import type { Address, KeyPairSigner } from "@solana/kit";
import { fetchMaybeEvent, getAttestEventInstruction, getClaimInstructionAsync } from "@siope/client";
import type { CoverWriter, EventReport, PolicyView } from "@siope/core/flows/interfaces";
import { TOKEN_2022_PROGRAM_ADDRESS, ata, eventPda, policyMintPda } from "./addresses";
import type { ChainReader } from "./reader";
import type { Connection } from "./rpc";

export class ChainWriter implements CoverWriter {
  constructor(
    private readonly conn: Connection,
    private readonly reader: ChainReader,
    private readonly attestors: (KeyPairSigner | null)[],
    private readonly cranker: KeyPairSigner,
  ) {}

  async attest(index: number, r: EventReport): Promise<{ event: string; signature: string }> {
    const attestor = this.attestors[index];
    if (!attestor) throw new Error(`this process does not hold attestor key ${index + 1}`);
    const event = await eventPda(this.reader.pool, r.districtCode, r.startTs);
    // Idempotent: a rerun after a dropped confirmation must not fail on AlreadyAttested.
    const existing = await fetchMaybeEvent(this.conn.rpc, event);
    if (existing.exists && existing.data.attestations & (1 << index)) return { event, signature: "already-attested" };
    const ix = getAttestEventInstruction({
      attestor,
      pool: this.reader.pool,
      event,
      districtCode: r.districtCode,
      startTs: BigInt(r.startTs),
      endTs: BigInt(r.endTs),
      evidenceHash: r.evidenceHash,
      sourceUrlHash: r.sourceUrlHash,
      replay: r.replay,
    });
    const signature = await this.conn.send(attestor, [ix]);
    this.reader.invalidate();
    return { event, signature };
  }

  async claim(p: PolicyView, event: string): Promise<string> {
    const { mint } = await this.reader.poolState();
    const holder = p.holder as Address;
    const ix = await getClaimInstructionAsync({
      cranker: this.cranker,
      pool: this.reader.pool,
      policy: p.address as Address,
      event: event as Address,
      holder,
      holderNft: await ata(holder, await policyMintPda(p.address as Address), TOKEN_2022_PROGRAM_ADDRESS),
      mint,
    });
    const signature = await this.conn.send(this.cranker, [ix]);
    this.reader.invalidate();
    return signature;
  }
}
