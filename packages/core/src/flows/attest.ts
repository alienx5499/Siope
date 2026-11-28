// Read one tracker record, hash the snapshot, and have both attestors sign each district's event.
import { districtByName } from "../model/districts";
import { sha256, toHex } from "../model/evidence";
import { replayWindow } from "../model/replay";
import type { CoverWriter, EventReport, Log, TrackerSource } from "./interfaces";

/** The exact text attestors hash, kept so anyone can re-hash it later (a live page changes after the attest). */
export type EvidenceDoc = { trackerId: string; sha256: string; sourceUrl: string; text: string };

/**
 * `attestors`: which of the two attestor keys this process holds (both in the demo server, one per host in production).
 * `archive`: stores the snapshot before anything is signed, so no hash goes on chain without its text.
 */
export type AttestDeps = { tracker: TrackerSource; writer: CoverWriter; log: Log; attestors?: number[]; archive?: (doc: EvidenceDoc) => Promise<void> };

export type AttestedEvent = { district: string; districtCode: number; event: string; report: EventReport; signatures: string[] };

export async function attestRecord(
  deps: AttestDeps,
  input: { trackerId: string; replay: boolean; now: number },
): Promise<AttestedEvent[]> {
  const { record, snapshot, via } = await deps.tracker.read(input.trackerId);
  const evidenceHash = await sha256(snapshot);
  const sourceUrlHash = await sha256(record.sourceUrl);
  const window = input.replay ? replayWindow(record, input.now) : { start: record.start, end: record.end };
  await deps.archive?.({ trackerId: input.trackerId, sha256: toHex(evidenceHash), sourceUrl: record.sourceUrl, text: snapshot });
  deps.log.info("tracker record read", { trackerId: input.trackerId, via, evidence: toHex(evidenceHash), replay: input.replay });

  const known = record.districts.flatMap((name) => {
    const d = districtByName(record.state, name);
    if (!d) deps.log.info("district not in LGD list, skipped", { state: record.state, name });
    return d ? [d] : [];
  });
  // Districts are independent events, so they are attested in parallel; within one event the
  // attestors sign in order, so the first signature creates the account deterministically.
  return Promise.all(
    known.map(async (district) => {
      const report: EventReport = { districtCode: district.lgd, startTs: window.start, endTs: window.end, evidenceHash, sourceUrlHash, replay: input.replay };
      const signatures: string[] = [];
      let event = "";
      for (const index of deps.attestors ?? [0, 1]) {
        const r = await deps.writer.attest(index, report);
        signatures.push(r.signature);
        event = r.event;
      }
      return { district: district.name, districtCode: district.lgd, event, report, signatures };
    }),
  );
}
