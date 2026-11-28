// Sign-in with Pollar (Google or email): the browser forwards its Pollar access token, Pollar's server
// API confirms it with our secret key, and the user's Pollar-managed Solana wallet becomes the session.
import { isAddress } from "@solana/kit";
import type { Session } from "./auth";

const API = "https://server.api.pollar.xyz/v3";
const SESSION_MS = 3_600_000;

type Verified = { userId: string; network: string; wallet: { type: string; address: string } | null };
type User = { id: string; wallets: { network: string; public_key: string }[] };

export class PollarAuth {
  constructor(
    private readonly secretKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private async call<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await this.fetchFn(`${API}${path}`, { ...init, headers: { "content-type": "application/json", "x-pollar-api-key": this.secretKey } });
    const body = (await res.json().catch(() => ({}))) as { content?: T; code?: string };
    if (!res.ok || !body.content) throw new Error(`Pollar ${path} refused (${res.status} ${body.code ?? ""})`.trim());
    return body.content;
  }

  /** Verifies the token (signature, expiry, our app) and returns a session for the user's Solana wallet. */
  async verify(token: string): Promise<Session> {
    let v: Verified;
    try {
      v = await this.call<Verified>("/tokens/verify", { method: "POST", body: JSON.stringify({ token }) });
    } catch {
      throw new Error("Pollar sign-in is invalid or expired");
    }
    if (v.network !== "testnet") throw new Error("Siope runs on devnet: use the Pollar test-mode app");
    return { wallet: await this.solanaWallet(v), expires: Date.now() + SESSION_MS, pollar: v.userId };
  }

  /** The token names one wallet; when it is the Stellar one, the user list has every chain's address. */
  private async solanaWallet(v: Verified): Promise<string> {
    if (v.wallet && isAddress(v.wallet.address)) return v.wallet.address;
    const { items } = await this.call<{ items: User[] }>(`/users?q=${encodeURIComponent(v.userId)}&limit=5`);
    const sol = items.find((u) => u.id === v.userId)?.wallets.find((w) => w.network === "SOLANA")?.public_key;
    if (!sol || !isAddress(sol)) throw new Error("Your Pollar account has no Solana wallet yet. Try again in a minute.");
    return sol;
  }
}

export function pollarFromEnv(): PollarAuth | null {
  const key = process.env.POLLAR_SECRET_KEY;
  return key ? new PollarAuth(key) : null;
}
