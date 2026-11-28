// Supabase project setup and data load. Idempotent; rerun any time.
//   bun run db setup   buckets (service key); with SUPABASE_ACCESS_TOKEN also applies supabase/migrations and turns on
//                      Sign in with Web3 (Solana) + the sign-in URLs, through the Management API
//   bun run db load    SFLC dataset rows, the evidence archive (exact text attestors hash) and the on-chain policy index
import { readdir, readFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { recordsFromEnv, type EvidenceRow } from "@siope/adapters/records";
import { ensureBuckets, SupabaseStore } from "@siope/adapters/store";
import { ChainReader } from "@siope/adapters/solana/reader";
import { CLUSTERS, connect } from "@siope/adapters/solana/rpc";
import { mapLimit } from "@siope/core/flows/concurrency";
import type { ShutdownRow } from "@siope/core/model/dataset";
import { sha256, toHex } from "@siope/core/model/evidence";
import type { Address } from "@solana/kit";

const ROOT = new URL("../", import.meta.url).pathname;
export const BUCKETS = [
  { id: "policy-cards", public: true },
  { id: "evidence", public: true },
  { id: "voice-notes", public: false },
] as const;

function env(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Set ${name} in .env`);
  return v;
}

export const projectRef = (url: string) => new URL(url).hostname.split(".")[0];

/** Sign-in URLs Supabase must allow: the SIWS message URI is https://<host> of the page that signs. */
export function signInUrls(appUrl: string | undefined): string[] {
  const hosts = ["http://localhost:3000", ...(appUrl ? [appUrl.replace(/\/$/, "")] : [])];
  return hosts.flatMap((h) => [h, `${h}/**`]);
}

export function mergeAllowList(current: string | null | undefined, add: string[]): string {
  return [...new Set([...(current ?? "").split(",").map((s) => s.trim()).filter(Boolean), ...add])].join(",");
}

async function buckets(): Promise<void> {
  await ensureBuckets(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), BUCKETS);
  for (const b of BUCKETS) console.info(`bucket ${b.id}: ${b.public ? "public read" : "private (signed URLs)"}`);
}

async function management(token: string, method: string, path: string, body?: unknown): Promise<unknown> {
  const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef(env("SUPABASE_URL"))}${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Management API ${method} ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

async function setup(): Promise<void> {
  await buckets();
  const token = process.env.SUPABASE_ACCESS_TOKEN;
  if (!token) {
    console.info("SUPABASE_ACCESS_TOKEN not set: skipped migrations and Web3 sign-in (see notes for the dashboard route).");
    return;
  }
  const dir = `${ROOT}supabase/migrations/`;
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
    await management(token, "POST", "/database/query", { query: await readFile(dir + file, "utf8") });
    console.info(`migration applied: ${file}`);
  }
  const auth = (await management(token, "GET", "/config/auth")) as { uri_allow_list?: string };
  await management(token, "PATCH", "/config/auth", {
    external_web3_solana_enabled: true,
    uri_allow_list: mergeAllowList(auth.uri_allow_list, signInUrls(process.env.APP_URL)),
  });
  console.info("Sign in with Web3 (Solana) on; sign-in URLs allowed.");
}

async function load(): Promise<void> {
  const records = recordsFromEnv();
  if (!records) throw new Error("Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env");
  const rows = (JSON.parse(await readFile(`${ROOT}data/sflc/shutdowns.json`, "utf8")) as { records: ShutdownRow[] }).records;
  await records.upsertShutdowns(rows);
  console.info(`sflc_shutdowns: ${rows.length} rows`);

  // Firecrawl markdown (live attests) and the saved HTML snapshots (fixture attests): both are hashed on chain.
  const raw = JSON.parse(gunzipSync(await readFile(`${ROOT}data/sflc/raw.json.gz`)).toString("utf8")) as Record<string, string>;
  const fixtures = JSON.parse(await readFile(`${ROOT}fixtures/sflc/snapshots.json`, "utf8")) as Record<string, string>;
  const urlOf = new Map(rows.map((r) => [r.trackerId, r.url]));
  const docs = [
    ...Object.entries(raw).map(([id, text]) => ({ id, text, path: `sflc/${id}.md`, type: "text/markdown; charset=utf-8" })),
    ...Object.entries(fixtures).map(([id, text]) => ({ id, text, path: `fixture/${id}.html`, type: "text/plain; charset=utf-8" })),
  ];
  const store = new SupabaseStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), "evidence");
  const evidence = await mapLimit(docs, 8, async (d): Promise<EvidenceRow> => {
    const bytes = new TextEncoder().encode(d.text);
    await store.put(d.path, bytes, d.type);
    return { trackerId: d.id, sha256: toHex(await sha256(d.text)), sourceUrl: urlOf.get(d.id) ?? null, objectPath: d.path, bytes: bytes.length };
  });
  await records.upsertEvidence(evidence);
  console.info(`evidence: ${evidence.length} documents archived`);

  const dep = JSON.parse(await readFile(`${ROOT}deploy/devnet.json`, "utf8")) as { pools: Record<string, Address> };
  const conn = connect(CLUSTERS.devnet);
  for (const [name, pool] of Object.entries(dep.pools)) {
    const policies = await new ChainReader(conn, pool).policies();
    await records.upsertPolicies(policies);
    console.info(`policies (${name} pool): ${policies.length} indexed`);
  }
}

if (import.meta.main) {
  const cmd = process.argv[2];
  if (cmd === "setup") await setup();
  else if (cmd === "load") await load();
  else throw new Error("usage: bun run db setup|load");
}
