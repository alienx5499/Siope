// Attestor worker. Each attestor runs this with its own key, on its own host:
//   bun run worker/src/main.ts --attestor 1 --pool main --records 1509,1511
// It reads each tracker record (Firecrawl when FIRECRAWL_API_KEY is set, else the saved snapshots),
// signs the event with its key, and cranks payouts once the event has both signatures.
import type { Address } from "@solana/kit";
import { clusterFromEnv, connect, signerFromEnv } from "@siope/adapters/solana/rpc";
import { poolServices } from "@siope/adapters/solana/services";
import { recordsFromEnv } from "@siope/adapters/records";
import { storeFromEnv } from "@siope/adapters/store";
import { trackerFromEnv } from "@siope/adapters/tracker";
import { voiceFromEnv } from "@siope/adapters/voice";
import { evidenceArchive } from "@siope/adapters/evidence";
import { attestRecord } from "@siope/core/flows/attest";
import { payEvent } from "@siope/core/flows/payout";
import snapshots from "../../fixtures/sflc/snapshots.json";
import deployment from "../../deploy/devnet.json";
import recordUrls from "../../data/sflc/urls.json";
import { recordId } from "@siope/core/model/sflc";

const ROOT = new URL("../../", import.meta.url).pathname;
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const log = { info: (m: string, d?: Record<string, unknown>) => console.log(new Date().toISOString(), m, d ? JSON.stringify(d) : "") };

const index = Number(arg("attestor", "1")) - 1;
if (index !== 0 && index !== 1) throw new Error("--attestor must be 1 or 2");
const poolName = arg("pool", "main") as "main" | "demo";
const replay = process.argv.includes("--replay");
const recordIds = arg("records", Object.keys(snapshots).join(",")).split(",");

const conn = connect(clusterFromEnv());
const pool = deployment.pools[poolName] as Address;
const signer = await signerFromEnv(`ATTESTOR_${index + 1}_KEYPAIR`, `${ROOT}.keys/attestor-${index + 1}.json`);
const cranker = await signerFromEnv("CRANKER_KEYPAIR", `${ROOT}.keys/deployer.json`);
const keys = index === 0 ? [signer, null] : [null, signer];
const { reader, writer } = poolServices(conn, pool, keys, cranker);
// With Firecrawl the attestor can read any of the tracker's records, not only the saved five.
const urls = Object.fromEntries(recordUrls.map((u) => [recordId(u), u]));
const tracker = trackerFromEnv(snapshots as Record<string, string>, (m) => log.info(m), urls);
const store = storeFromEnv("voice-notes", `${ROOT}app/public/files`, "/files", true);
const records = recordsFromEnv();
const archive = evidenceArchive(storeFromEnv("evidence", `${ROOT}app/public/files/evidence`, "/files/evidence"), records);
const { terms } = await reader.poolState();

for (const id of recordIds) {
  const now = Math.floor(Date.now() / 1000);
  const attested = await attestRecord({ tracker, writer, log, attestors: [index], archive }, { trackerId: id, replay, now }).catch((e: Error) => {
    log.info("attest skipped", { record: id, reason: e.message.split("\n")[0] });
    return [];
  });
  const confirmed = new Set((await reader.events()).filter((e) => e.confirmed).map((e) => e.address));
  for (const e of attested.filter((a) => confirmed.has(a.event))) {
    const paid = await payEvent(
      { reader, writer, voice: voiceFromEnv(), store, maxDaysPerEvent: terms.maxDaysPerEvent, log },
      { event: e.event, districtCode: e.districtCode, district: e.district, startTs: e.report.startTs, endTs: e.report.endTs },
    );
    // The payout is already on chain: a failed index write is logged, not fatal.
    await Promise.all(paid.map((p) => records?.recordPayout({ ...p, event: e.event, replay: false }).catch((err: Error) => log.info("claim index write failed", { reason: err.message }))));
    log.info("cranked", { record: id, district: e.district, paid: paid.length });
  }
}
process.exit(0);
