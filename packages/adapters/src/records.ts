// Off-chain rows in Supabase Postgres (tables in supabase/migrations). Server writes use the service role;
// a signed-in user's own rows are read with their Supabase access token, so row level security decides.
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { PolicyView } from "@siope/core/flows/interfaces";
import type { ShutdownRow } from "@siope/core/model/dataset";

export type PayoutRow = { signature: string; policy: string; event: string; holder: string; amount: bigint; replay: boolean; voicePath: string; voiceText: string };
export type EvidenceRow = { trackerId: string; sha256: string; sourceUrl: string | null; objectPath: string; bytes: number };
export type VoiceNoteRow = { policy: string; path: string; text: string; created_at: string };

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const UPSERT_BATCH = 500;

async function must<T>(q: PromiseLike<{ data: T | null; error: { message: string } | null }>, what: string): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(`Supabase ${what} failed: ${error.message}`);
  return data as T;
}

export class SupabaseRecords {
  private readonly db: SupabaseClient;
  constructor(url: string, serviceKey: string) {
    this.db = createClient(url, serviceKey, opts);
  }

  private async upsert(table: string, rows: object[], onConflict: string): Promise<void> {
    for (let i = 0; i < rows.length; i += UPSERT_BATCH) await must(this.db.from(table).upsert(rows.slice(i, i + UPSERT_BATCH), { onConflict }), `upsert ${table}`);
  }

  async recordPayout(p: PayoutRow): Promise<void> {
    await this.upsert("claims", [{ signature: p.signature, policy: p.policy, event: p.event, holder: p.holder, amount: p.amount.toString(), replay: p.replay }], "signature");
    await must(this.db.from("voice_notes").insert({ holder: p.holder, policy: p.policy, claim_signature: p.signature, path: p.voicePath, text: p.voiceText }), "insert voice_notes");
  }

  /** Removes a claim and its voice note rows (cascade); used by the live check to clean up. */
  async deleteClaim(signature: string): Promise<void> {
    await must(this.db.from("claims").delete().eq("signature", signature), "delete claim");
  }

  recordCard(policy: string, status: string, pngUrl: string, svgUrl: string): Promise<void> {
    return this.upsert("card_snapshots", [{ policy, status, png_url: pngUrl, svg_url: svgUrl, created_at: new Date().toISOString() }], "policy,status");
  }

  upsertPolicies(rows: PolicyView[]): Promise<void> {
    return this.upsert(
      "policies",
      rows.map((p) => ({
        address: p.address, pool: p.pool, holder: p.holder, serial: p.serial, district_code: p.districtCode, state_code: p.stateCode,
        daily_cover: p.dailyCover.toString(), days: p.days, paid_days: p.paidDays, start_ts: p.startTs, end_ts: p.endTs, status: p.status,
        updated_at: new Date().toISOString(),
      })),
      "address",
    );
  }

  upsertShutdowns(rows: ShutdownRow[]): Promise<void> {
    return this.upsert(
      "sflc_shutdowns",
      rows.map((r) => ({
        tracker_id: r.trackerId, url: r.url, state: r.state, state_lgd: r.stateLgd, start_ts: r.start, end_ts: r.end, nature: r.nature,
        network: r.network, status: r.status, published: r.published, duration_hours: r.durationHours, order_pdf: r.orderPdf,
        districts: r.districts, page_sha256: r.pageSha256,
      })),
      "tracker_id",
    );
  }

  upsertEvidence(rows: EvidenceRow[]): Promise<void> {
    return this.upsert(
      "evidence",
      rows.map((r) => ({ tracker_id: r.trackerId, sha256: r.sha256, source_url: r.sourceUrl, object_path: r.objectPath, bytes: r.bytes })),
      "object_path",
    );
  }

  /** The archived snapshot whose SHA-256 is `hex` (the first one stored), or null. */
  async evidenceByHash(hex: string): Promise<{ trackerId: string; objectPath: string } | null> {
    const rows = await must<{ tracker_id: string; object_path: string }[]>(
      this.db.from("evidence").select("tracker_id,object_path").eq("sha256", hex).order("created_at").limit(1),
      "read evidence",
    );
    return rows[0] ? { trackerId: rows[0].tracker_id, objectPath: rows[0].object_path } : null;
  }

  /** Server-side owner filter, for sessions that did not come from Supabase sign-in (the wallet is already verified). */
  voiceNotesOf(wallet: string): Promise<VoiceNoteRow[]> {
    return must<VoiceNoteRow[]>(this.db.from("voice_notes").select("policy,path,text,created_at").eq("holder", wallet).order("created_at", { ascending: false }), "read voice_notes");
  }
}

/** A client acting as the signed-in user: row level security returns only the rows its policies allow. */
export function asUser(url: string, anonKey: string, accessToken: string): SupabaseClient {
  return createClient(url, anonKey, { ...opts, global: { headers: { Authorization: `Bearer ${accessToken}` } } });
}

export function ownVoiceNotes(user: SupabaseClient): Promise<VoiceNoteRow[]> {
  return must<VoiceNoteRow[]>(user.from("voice_notes").select("policy,path,text,created_at").order("created_at", { ascending: false }), "read own voice_notes");
}

/** null until SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are set; callers skip the off-chain index then. */
export function recordsFromEnv(): SupabaseRecords | null {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? new SupabaseRecords(url, key) : null;
}
