// Server wiring for Pollar wallets: sign-in, the issuer that buys cover for them, the server faucet,
// orders and webhook deliveries. Off until POLLAR_SECRET_KEY is set.
import "server-only";
import { join } from "node:path";
import { limiterFromEnv } from "@siope/adapters/limiter";
import { pollarFromEnv } from "@siope/adapters/pollar";
import { ordersFromEnv } from "@siope/adapters/pollar-store";
import { ChainIssuer } from "@siope/adapters/solana/issuer";
import { signerFromEnv } from "@siope/adapters/solana/rpc";
import { ChainFaucet, ChainTransfers } from "@siope/adapters/solana/transfers";
import type { CoverIssuer } from "@siope/core/flows/interfaces";
import type { Session } from "@siope/adapters/auth";
import { currentSession } from "./session";
import { KEYS, deployed, deps } from "./deps";

let cached: ReturnType<typeof build> | null = null;

async function build() {
  const auth = pollarFromEnv();
  if (!auth) throw new Error("Pollar is not configured: set POLLAR_SECRET_KEY.");
  const { conn } = deps();
  const d = deployed();
  const [issuerKey, faucetKey] = await Promise.all([
    signerFromEnv("ISSUER_KEYPAIR", join(KEYS, "issuer.json")),
    // The faucet authority is the deployer: it holds the tUSDC seed supply the pools were funded from.
    signerFromEnv("CRANKER_KEYPAIR", join(KEYS, "deployer.json")),
  ]);
  const issuers = new Map<string, CoverIssuer>(Object.values(d.pools).map((pool) => [pool, new ChainIssuer(conn, pool, d.mint, issuerKey)]));
  const store = ordersFromEnv();
  return {
    auth,
    issuerAddress: issuerKey.address,
    issuerFor(pool: string): CoverIssuer {
      const issuer = issuers.get(pool);
      if (!issuer) throw new Error(`unknown pool ${pool}`);
      return issuer;
    },
    hasPool: (pool: string) => issuers.has(pool),
    transfers: new ChainTransfers(conn),
    faucet: new ChainFaucet(conn, d.mint, faucetKey),
    limiter: limiterFromEnv(),
    orders: store,
    events: store,
  };
}

export function pollar() {
  return (cached ??= build());
}

/** The signed-in Pollar session, or null for wallet sign-ins and visitors. */
export async function pollarSession(): Promise<(Session & { pollar: string }) | null> {
  const s = await currentSession();
  return s?.pollar ? (s as Session & { pollar: string }) : null;
}

export const signInFirst = () => Response.json({ error: "Sign in with Google (Pollar) first." }, { status: 401 });
