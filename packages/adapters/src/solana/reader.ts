// Reads pool state from chain. Every read is a query: nothing here writes.
import { getBase64Decoder, getU32Encoder, type Address, type Base64EncodedBytes } from "@solana/kit";
import {
  EVENT_DISCRIMINATOR,
  POLICY_DISCRIMINATOR,
  SIOPE_PROGRAM_ADDRESS,
  fetchMaybeClaimReceipt,
  fetchPool,
  getEventDecoder,
  getPolicyDecoder,
  PolicyStatus,
  type Pool,
} from "@siope/client";
import { toHex } from "@siope/core/model/evidence";
import type { CoverReader, EventView, PolicyView } from "@siope/core/flows/interfaces";
import { receiptPda } from "./addresses";
import { TtlCache } from "./cache";
import type { Connection } from "./rpc";

const b64 = getBase64Decoder();
const OFFSET_POOL = 8n;
const OFFSET_HOLDER = 40n;
const OFFSET_DISTRICT = 88n;

const memcmp = (offset: bigint, bytes: Uint8Array) => ({
  memcmp: { offset, bytes: b64.decode(bytes) as Base64EncodedBytes, encoding: "base64" as const },
});
const disc = (d: Uint8Array) => memcmp(0n, d);

function policyView(address: string, data: Uint8Array): PolicyView {
  const p = getPolicyDecoder().decode(data);
  return {
    address,
    pool: p.pool,
    holder: p.holder,
    serial: Number(p.serial),
    districtCode: p.districtCode,
    stateCode: p.stateCode,
    dailyCover: p.dailyCover,
    days: p.days,
    paidDays: p.paidDays,
    startTs: Number(p.startTs),
    endTs: Number(p.endTs),
    status: p.status === PolicyStatus.Active ? "active" : "expired",
  };
}

function eventView(address: string, data: Uint8Array): EventView {
  const e = getEventDecoder().decode(data);
  return {
    address,
    districtCode: e.districtCode,
    startTs: Number(e.startTs),
    endTs: Number(e.endTs),
    evidenceHash: toHex(new Uint8Array(e.evidenceHash)),
    replay: e.replay,
    confirmed: e.confirmed,
    attestations: e.attestations,
  };
}

export class ChainReader implements CoverReader {
  private readonly cache: TtlCache<unknown>;
  constructor(
    private readonly conn: Connection,
    readonly pool: Address,
    ttlMs = 5_000,
  ) {
    this.cache = new TtlCache(ttlMs);
  }

  private cached<T>(key: string, load: () => Promise<T>): Promise<T> {
    return this.cache.get(key, load) as Promise<T>;
  }

  /** Called after a write so the next read sees fresh state. */
  invalidate(): void {
    this.cache.clear();
  }

  poolState(): Promise<Pool> {
    return this.cached(`pool`, async () => (await fetchPool(this.conn.rpc, this.pool)).data);
  }

  private async scan<T>(filters: object[], view: (a: string, d: Uint8Array) => T): Promise<T[]> {
    const rows = await this.conn.rpc
      .getProgramAccounts(SIOPE_PROGRAM_ADDRESS, { encoding: "base64", filters: filters as never })
      .send();
    return (rows as unknown as { pubkey: string; account: { data: [string, string] } }[]).map((r) =>
      view(r.pubkey, Uint8Array.from(Buffer.from(r.account.data[0], "base64"))),
    );
  }

  private poolFilter() {
    return { memcmp: { offset: OFFSET_POOL, bytes: this.pool, encoding: "base58" as const } };
  }

  policiesInDistrict(districtCode: number): Promise<PolicyView[]> {
    return this.cached(`d:${districtCode}`, () =>
      this.scan(
        [disc(new Uint8Array(POLICY_DISCRIMINATOR)), this.poolFilter(), memcmp(OFFSET_DISTRICT, new Uint8Array(getU32Encoder().encode(districtCode)))],
        policyView,
      ),
    );
  }

  policiesOf(holder: string): Promise<PolicyView[]> {
    return this.cached(`h:${holder}`, () =>
      this.scan(
        [disc(new Uint8Array(POLICY_DISCRIMINATOR)), this.poolFilter(), { memcmp: { offset: OFFSET_HOLDER, bytes: holder, encoding: "base58" } }],
        policyView,
      ),
    );
  }

  /** Every policy in the pool (one scan; for the off-chain index). */
  policies(): Promise<PolicyView[]> {
    return this.scan([disc(new Uint8Array(POLICY_DISCRIMINATOR)), this.poolFilter()], policyView);
  }

  events(): Promise<EventView[]> {
    return this.cached("events", async () =>
      (await this.scan([disc(new Uint8Array(EVENT_DISCRIMINATOR)), this.poolFilter()], eventView)).sort((a, b) => b.startTs - a.startTs),
    );
  }

  /** Any pool's policy at `address`; null for a missing account or one that is not a Siope policy. */
  async policy(address: Address): Promise<PolicyView | null> {
    const info = await this.conn.rpc.getAccountInfo(address, { encoding: "base64" }).send();
    if (!info.value || info.value.owner !== SIOPE_PROGRAM_ADDRESS) return null;
    const data = Uint8Array.from(Buffer.from(info.value.data[0], "base64"));
    return POLICY_DISCRIMINATOR.every((b, i) => data[i] === b) ? policyView(address, data) : null;
  }

  async hasReceipt(policy: string, event: string): Promise<boolean> {
    const r = await fetchMaybeClaimReceipt(this.conn.rpc, await receiptPda(policy as Address, event as Address));
    return r.exists;
  }
}
