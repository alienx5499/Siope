// Surfpool cheatcodes. Program loading writes the upgradeable-loader accounts straight from the local build:
// surfpool 1.0.1 rejects our buffer writes ("invalid file header"), so `solana program deploy` cannot be used there.
import { getAddressEncoder, getProgramDerivedAddress, type Address } from "@solana/kit";

const LOADER = "BPFLoaderUpgradeab1e11111111111111111111111" as Address;

export async function cheat(rpc: string, method: string, params: unknown[]): Promise<unknown> {
  const res = await fetch(rpc, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const body = (await res.json()) as { result?: unknown; error?: unknown };
  if (body.error) throw new Error(`${method} failed: ${JSON.stringify(body.error)}`);
  return body.result;
}

const hex = (b: Uint8Array) => Buffer.from(b).toString("hex");

export async function loadProgram(rpc: string, programId: Address, so: Uint8Array, authority: Address): Promise<void> {
  const enc = getAddressEncoder();
  const [programData] = await getProgramDerivedAddress({ programAddress: LOADER, seeds: [enc.encode(programId)] });
  const program = new Uint8Array(36);
  program.set([2, 0, 0, 0]);
  program.set(enc.encode(programData), 4);
  const data = new Uint8Array(45 + so.length);
  data.set([3, 0, 0, 0]);
  data[12] = 1;
  data.set(enc.encode(authority), 13);
  data.set(so, 45);
  const rent = 10_000_000_000;
  await cheat(rpc, "surfnet_setAccount", [programData, { lamports: rent, data: hex(data), owner: LOADER, executable: false }]);
  await cheat(rpc, "surfnet_setAccount", [programId, { lamports: 1_141_440, data: hex(program), owner: LOADER, executable: true }]);
}

export async function timeTravel(rpc: string, absoluteSecs: number): Promise<void> {
  await cheat(rpc, "surfnet_timeTravel", [{ absoluteTimestamp: absoluteSecs * 1000 }]);
}
