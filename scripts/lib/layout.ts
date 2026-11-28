// Upgrade check: every account the deployed program has written must still decode with the new
// build's layouts. Reads all program accounts once (devnet reads only) and decodes each by type.
import { getBase64Encoder, type Address, type Decoder, type ReadonlyUint8Array } from "@solana/kit";
import * as c from "@siope/client";
import type { Connection } from "@siope/adapters/solana/rpc";

type Layout = { name: string; discriminator: ReadonlyUint8Array; decoder: Decoder<object>; size?: number };

const LAYOUTS: Layout[] = [
  { name: "Pool", discriminator: c.POOL_DISCRIMINATOR, decoder: c.getPoolDecoder() },
  { name: "Policy", discriminator: c.POLICY_DISCRIMINATOR, decoder: c.getPolicyDecoder(), size: c.getPolicySize() },
  { name: "Event", discriminator: c.EVENT_DISCRIMINATOR, decoder: c.getEventDecoder(), size: c.getEventSize() },
  { name: "ClaimReceipt", discriminator: c.CLAIM_RECEIPT_DISCRIMINATOR, decoder: c.getClaimReceiptDecoder(), size: c.getClaimReceiptSize() },
  { name: "LpPosition", discriminator: c.LP_POSITION_DISCRIMINATOR, decoder: c.getLpPositionDecoder(), size: c.getLpPositionSize() },
  { name: "FaucetClaim", discriminator: c.FAUCET_CLAIM_DISCRIMINATOR, decoder: c.getFaucetClaimDecoder(), size: c.getFaucetClaimSize() },
  { name: "DistrictRisk", discriminator: c.DISTRICT_RISK_DISCRIMINATOR, decoder: c.getDistrictRiskDecoder(), size: c.getDistrictRiskSize() },
  { name: "PoolIssuer", discriminator: c.POOL_ISSUER_DISCRIMINATOR, decoder: c.getPoolIssuerDecoder(), size: c.getPoolIssuerSize() },
  { name: "PremiumReceipt", discriminator: c.PREMIUM_RECEIPT_DISCRIMINATOR, decoder: c.getPremiumReceiptDecoder(), size: c.getPremiumReceiptSize() },
];

const startsWith = (data: ReadonlyUint8Array, prefix: ReadonlyUint8Array) => prefix.every((b, i) => data[i] === b);

/** What a set of account bodies decodes to: a count per type, and every account that fails. */
export function decodeAll(accounts: { address: string; data: ReadonlyUint8Array }[]) {
  const counts: Record<string, number> = {};
  const failures: string[] = [];
  for (const a of accounts) {
    const layout = LAYOUTS.find((l) => startsWith(a.data, l.discriminator));
    if (!layout) {
      failures.push(`${a.address}: unknown discriminator`);
      continue;
    }
    try {
      layout.decoder.decode(a.data);
      if (layout.size !== undefined && a.data.length !== layout.size) throw new Error(`size ${a.data.length}, layout ${layout.size}`);
      counts[layout.name] = (counts[layout.name] ?? 0) + 1;
    } catch (e) {
      failures.push(`${a.address} (${layout.name}): ${(e as Error).message}`);
    }
  }
  return { counts, failures };
}

export async function liveLayouts(conn: Connection, programId: Address) {
  const rows = await conn.rpc.getProgramAccounts(programId, { encoding: "base64" }).send();
  const b64 = getBase64Encoder();
  return decodeAll(rows.map((r) => ({ address: r.pubkey, data: b64.encode(r.account.data[0]) })));
}
