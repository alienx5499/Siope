// One server faucet send per Pollar user and per wallet every 24 hours, like the on-chain faucet.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { FaucetLimiter } from "@siope/core/flows/interfaces";

const WINDOW_MS = 86_400_000;
const keys = (userId: string, wallet: string) => [`u:${userId}`, `w:${wallet}`];

/** shortcut: per process only, so serverless instances do not share it; production uses SupabaseLimiter. */
export class MemoryLimiter implements FaucetLimiter {
  private readonly last = new Map<string, number>();
  constructor(private readonly now: () => number = Date.now) {}

  async take(userId: string, wallet: string): Promise<boolean> {
    const ks = keys(userId, wallet);
    if (ks.some((k) => this.now() - (this.last.get(k) ?? -Infinity) < WINDOW_MS)) return false;
    ks.forEach((k) => this.last.set(k, this.now()));
    return true;
  }

  async release(userId: string, wallet: string): Promise<void> {
    keys(userId, wallet).forEach((k) => this.last.delete(k));
  }
}

/** Atomic check-and-set in Postgres (functions in supabase/migrations, service role only). */
export class SupabaseLimiter implements FaucetLimiter {
  private readonly db: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }

  async take(userId: string, wallet: string): Promise<boolean> {
    const { data, error } = await this.db.rpc("take_pollar_faucet", { p_user: userId, p_wallet: wallet });
    if (error) throw new Error(`faucet limit check failed: ${error.message}`);
    return data === true;
  }

  async release(userId: string, wallet: string): Promise<void> {
    const { error } = await this.db.rpc("release_pollar_faucet", { p_user: userId, p_wallet: wallet });
    if (error) throw new Error(`faucet limit release failed: ${error.message}`);
  }
}

export function limiterFromEnv(): FaucetLimiter {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? new SupabaseLimiter(url, key) : new MemoryLimiter();
}
