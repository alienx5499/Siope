// Archives the exact tracker text behind events attested before the evidence archive existed. Firecrawl serves its
// cached page for a while, so a re-read often returns the very markdown the attestors hashed: a file is archived only
// when its SHA-256 equals an on-chain evidence hash, so nothing unproven is stored.
// Run: bun run scripts/evidence-backfill.ts --cluster devnet [--dry-run] [--records 1499,1504,1509,1511,1515]
import type { Address } from "@solana/kit";
import { CLUSTERS, connect } from "@siope/adapters/solana/rpc";
import { ChainReader } from "@siope/adapters/solana/reader";
import { FirecrawlTracker } from "@siope/adapters/tracker";
import { recordsFromEnv } from "@siope/adapters/records";
import { storeFromEnv } from "@siope/adapters/store";
import { evidenceArchive, findEvidence } from "@siope/adapters/evidence";
import { sha256, toHex } from "@siope/core/model/evidence";
import { recordId } from "@siope/core/model/sflc";
import snapshots from "../fixtures/sflc/snapshots.json";
import recordUrls from "../data/sflc/urls.json";
import { arg, log } from "./lib/context";

const ROOT = new URL("../", import.meta.url).pathname;
const dry = process.argv.includes("--dry-run");
const cluster = arg("cluster", "devnet");
const dep = (await Bun.file(`${ROOT}deploy/${cluster}.json`).json()) as { pools: Record<string, Address> };
const key = process.env.FIRECRAWL_API_KEY;
if (!key) throw new Error("FIRECRAWL_API_KEY is not set");
const store = storeFromEnv("evidence", `${ROOT}app/public/files/evidence`, "/files/evidence");
const records = recordsFromEnv();
const conn = connect(CLUSTERS[cluster] ?? CLUSTERS.devnet);

const events = (await Promise.all(Object.values(dep.pools).map((p) => new ChainReader(conn, p).events()))).flat();
const open = [];
for (const e of events) if (!(await findEvidence(store, records, e.evidenceHash))) open.push(e);
log.info("events without archived evidence", { total: events.length, open: open.length });

const tracker = new FirecrawlTracker(key, Object.fromEntries(recordUrls.flatMap((u) => { const id = recordId(u); return id ? [[id, u]] : []; })));
const ids = arg("records", Object.keys(snapshots).join(",")).split(",");
const archive = evidenceArchive(store, records);
for (const id of ids) {
  if (!open.length) break;
  if (!/^\d+$/.test(id)) continue;
  const { record, snapshot } = await tracker.read(id);
  const hex = toHex(await sha256(snapshot));
  const hits = open.filter((e) => e.evidenceHash === hex);
  log.info("tracker record read", { id, sha256: hex.slice(0, 12), matches: hits.map((e) => e.address) });
  if (!hits.length || dry) continue;
  await archive({ trackerId: id, sha256: hex, sourceUrl: record.sourceUrl, text: snapshot });
  open.splice(0, open.length, ...open.filter((e) => e.evidenceHash !== hex));
}
log.info(dry ? "dry run: nothing written" : "done", { stillOpen: open.map((e) => e.address) });
