// Session for off-chain data. Local: verify the SIWS signature here and issue an HMAC-signed cookie.
// With Supabase keys the same signed message is exchanged for a Supabase session (Sign in with Web3).
import * as ed from "@noble/ed25519";
import { createClient } from "@supabase/supabase-js";
import { getAddressEncoder, type Address } from "@solana/kit";
import { parseSiws, siwsAcceptable } from "@siope/core/model/siws";

/** `sb` is the Supabase access token when sign-in went through Supabase (row level security reads use it).
 * `pollar` is the Pollar user id when the wallet is a Pollar-managed wallet (it cannot sign program calls). */
export type Session = { wallet: string; expires: number; sb?: string; pollar?: string };

export interface AuthPort {
  verify(message: string, signature: Uint8Array, expect: { domain: string; nonce: string }): Promise<Session>;
}

const enc = new TextEncoder();
const b64url = (b: Uint8Array) => Buffer.from(b).toString("base64url");

async function hmac(secret: string, data: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data))));
}

export async function issueToken(secret: string, s: Session): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(s)));
  return `${body}.${await hmac(secret, body)}`;
}

export async function readToken(secret: string, token: string | undefined): Promise<Session | null> {
  const [body, mac] = (token ?? "").split(".");
  if (!body || !mac || (await hmac(secret, body)) !== mac) return null;
  const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
  return s.expires > Date.now() ? s : null;
}

async function checkSignature(message: string, signature: Uint8Array, expect: { domain: string; nonce: string }): Promise<string> {
  const f = parseSiws(message);
  if (!f || !siwsAcceptable(f, { ...expect, now: Date.now() })) throw new Error("sign-in message is invalid or expired");
  const pub = new Uint8Array(getAddressEncoder().encode(f.address as Address));
  if (!(await ed.verifyAsync(signature, enc.encode(message), pub))) throw new Error("signature does not match the wallet");
  return f.address;
}

const DAY_MS = 86_400_000;

export class LocalAuth implements AuthPort {
  async verify(message: string, signature: Uint8Array, expect: { domain: string; nonce: string }): Promise<Session> {
    return { wallet: await checkSignature(message, signature, expect), expires: Date.now() + DAY_MS };
  }
}

export class SupabaseAuth implements AuthPort {
  private readonly client;
  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, { auth: { persistSession: false } });
  }

  async verify(message: string, signature: Uint8Array, expect: { domain: string; nonce: string }): Promise<Session> {
    const wallet = await checkSignature(message, signature, expect);
    const { data, error } = await this.client.auth.signInWithWeb3({ chain: "solana", message, signature });
    if (error || !data.session) throw new Error(`Supabase sign-in failed: ${error?.message ?? "no session"}`);
    // Our session ends with the Supabase token, so owner reads never run on an expired token.
    return { wallet, expires: (data.session.expires_at ?? 0) * 1000 || Date.now() + 3_600_000, sb: data.session.access_token };
  }
}

/** Supabase sign-in needs the app's https://<host> in the project's redirect URLs (localhost over http works by default). */
export function authFromEnv(): AuthPort {
  const url = process.env.SUPABASE_URL;
  const anon = process.env.SUPABASE_ANON_KEY;
  return url && anon ? new SupabaseAuth(url, anon) : new LocalAuth();
}
