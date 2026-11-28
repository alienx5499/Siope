// Live attests hash the tracker page as Firecrawl returned it at that moment; the page changes later, so the exact
// text is archived under its hash (public bucket + evidence index) for anyone to re-hash.
import type { EvidenceDoc } from "@siope/core/flows/attest";
import type { BlobStore } from "@siope/core/flows/interfaces";
import type { SupabaseRecords } from "./records";

export const evidencePath = (sha256: string) => `live/${sha256}.md`;

export function evidenceArchive(store: BlobStore, records: SupabaseRecords | null) {
  return async (doc: EvidenceDoc): Promise<void> => {
    const bytes = new TextEncoder().encode(doc.text);
    const objectPath = evidencePath(doc.sha256);
    await store.put(objectPath, bytes, "text/markdown; charset=utf-8");
    await records?.upsertEvidence([{ trackerId: doc.trackerId, sha256: doc.sha256, sourceUrl: doc.sourceUrl, objectPath, bytes: bytes.length }]);
  };
}

/** Where the archived text for `sha256` can be downloaded, with its tracker record when the index knows it. */
export async function findEvidence(store: BlobStore, records: SupabaseRecords | null, sha256: string): Promise<{ url: string; trackerId?: string } | null> {
  const row = await records?.evidenceByHash(sha256).catch(() => null);
  if (row) return { url: await store.url(row.objectPath), trackerId: row.trackerId };
  return (await store.has(evidencePath(sha256))) ? { url: await store.url(evidencePath(sha256)) } : null;
}
