// Registers tUSDC (the mint in deploy/<cluster>.json) in the Pollar app: Tokens (it shows by name in
// Pollar wallets) and Sponsored fees > Token transfer sponsorship (Pollar pays the fee of the premium
// transfer). Reversible: `--disable` turns sponsorship off and removes the token.
// Uses POLLAR_SECRET_KEY from .env. `--dry-run` prints the calls and sends nothing.
//   bun run pollar:token [--cluster devnet] [--dry-run] [--disable]
import { TUSDC } from "@siope/core/model/token";
import { arg, log } from "./lib/context";

const API = "https://server.api.pollar.xyz/v3";
const key = process.env.POLLAR_SECRET_KEY;
if (!key) throw new Error("POLLAR_SECRET_KEY is not set");
const dep = await Bun.file(new URL(`../deploy/${arg("cluster", "devnet")}.json`, import.meta.url)).json();
if (!dep.mint) throw new Error("no mint in the deployment file: run setup first");
const dry = process.argv.includes("--dry-run");
const off = process.argv.includes("--disable");

const token = { chain: "SOLANA", code: TUSDC.symbol, issuer: dep.mint as string, name: TUSDC.name, decimals: 6 };
const sponsor = { chain: "SOLANA", code: TUSDC.symbol, issuer: dep.mint as string, sponsor_transfer: !off };
const calls: [string, string, object][] = off
  ? [["PATCH", "/treasury/sponsorship/asset-transfer", sponsor], ["POST", "/assets/disable", token]]
  : [["POST", "/assets/enable", token], ["PATCH", "/treasury/sponsorship/asset-transfer", sponsor]];

for (const [method, path, body] of calls) {
  if (dry) {
    log.info(`[dry-run] ${method} ${path}`, body as Record<string, unknown>);
    continue;
  }
  const res = await fetch(`${API}${path}`, { method, headers: { "content-type": "application/json", "x-pollar-api-key": key }, body: JSON.stringify(body) });
  const out = (await res.json().catch(() => ({}))) as { code?: string };
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${out.code ?? ""}`);
  log.info(`${method} ${path}`, { code: out.code });
}
