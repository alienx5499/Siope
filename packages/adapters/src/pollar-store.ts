// Cover orders and webhook deliveries for Pollar wallets: Supabase tables (service role) in production,
// process memory when Supabase is not configured.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CoverOrder, EventLog, OrderRefund, OrderStore } from "@siope/core/flows/interfaces";

type Row = {
  id: string; holder: string; pool: string; district_code: number; state_code: number; days: number;
  daily_cover: string; premium: string; signature: string | null; policy: string | null;
  refund_reason: string | null; refund_signature: string | null;
};

const toRow = (o: CoverOrder): Row => ({
  id: o.id, holder: o.holder, pool: o.pool, district_code: o.districtCode, state_code: o.stateCode, days: o.days,
  daily_cover: o.dailyCover.toString(), premium: o.premium.toString(), signature: o.signature ?? null, policy: o.policy ?? null,
  refund_reason: o.refund?.reason ?? null, refund_signature: o.refund?.signature ?? null,
});

const fromRow = (r: Row): CoverOrder => ({
  id: r.id, holder: r.holder, pool: r.pool, districtCode: r.district_code, stateCode: r.state_code, days: r.days,
  dailyCover: BigInt(r.daily_cover), premium: BigInt(r.premium), signature: r.signature ?? undefined, policy: r.policy ?? undefined,
  refund: r.refund_reason == null ? undefined : { reason: r.refund_reason, signature: r.refund_signature ?? undefined },
});

async function must<T>(q: PromiseLike<{ data: T | null; error: { message: string; code?: string } | null }>, what: string): Promise<T | null> {
  const { data, error } = await q;
  if (error) throw new Error(`Supabase ${what} failed: ${error.message}`);
  return data;
}

export class SupabaseOrders implements OrderStore, EventLog {
  private readonly db: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async create(o: CoverOrder): Promise<void> {
    await must(this.db.from("pollar_orders").insert(toRow(o)), "insert order");
  }

  async get(id: string): Promise<CoverOrder | null> {
    const r = await must(this.db.from("pollar_orders").select().eq("id", id).maybeSingle<Row>(), "read order");
    return r && fromRow(r);
  }

  async latestOpen(holder: string): Promise<CoverOrder | null> {
    const q = this.db.from("pollar_orders").select().eq("holder", holder).is("signature", null).order("created_at", { ascending: false }).limit(1);
    const r = await must(q.maybeSingle<Row>(), "read open order");
    return r && fromRow(r);
  }

  async settle(id: string, signature: string, policy: string): Promise<void> {
    await must(this.db.from("pollar_orders").update({ signature, policy }).eq("id", id), "settle order");
  }

  async refunded(id: string, signature: string, refund: OrderRefund): Promise<void> {
    const row = { signature, refund_reason: refund.reason, refund_signature: refund.signature ?? null };
    await must(this.db.from("pollar_orders").update(row).eq("id", id), "record refund");
  }

  async firstSeen(id: string): Promise<boolean> {
    const { error } = await this.db.from("pollar_webhook_events").insert({ id });
    if (!error) return true;
    if (error.code === "23505") return false; // unique violation: delivered before
    throw new Error(`Supabase webhook log failed: ${error.message}`);
  }
}

/** shortcut: per process only (local dev); a serverless host needs SupabaseOrders. */
export class MemoryOrders implements OrderStore, EventLog {
  private readonly orders = new Map<string, CoverOrder>();
  private readonly seen = new Set<string>();

  async create(o: CoverOrder): Promise<void> {
    this.orders.set(o.id, o);
  }
  async get(id: string): Promise<CoverOrder | null> {
    return this.orders.get(id) ?? null;
  }
  async latestOpen(holder: string): Promise<CoverOrder | null> {
    return [...this.orders.values()].reverse().find((o) => o.holder === holder && !o.signature) ?? null;
  }
  async settle(id: string, signature: string, policy: string): Promise<void> {
    const o = this.orders.get(id);
    if (o) this.orders.set(id, { ...o, signature, policy });
  }
  async refunded(id: string, signature: string, refund: OrderRefund): Promise<void> {
    const o = this.orders.get(id);
    if (o) this.orders.set(id, { ...o, signature, refund });
  }
  async firstSeen(id: string): Promise<boolean> {
    if (this.seen.has(id)) return false;
    this.seen.add(id);
    return true;
  }
}

export function ordersFromEnv(): OrderStore & EventLog {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? new SupabaseOrders(url, key) : new MemoryOrders();
}
