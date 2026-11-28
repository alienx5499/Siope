// The evidence archive wired to this deployment's store and index (see @siope/adapters/evidence).
import "server-only";
import type { EvidenceDoc } from "@siope/core/flows/attest";
import { evidenceArchive, findEvidence } from "@siope/adapters/evidence";
import { deps } from "./deps";

export const archiveEvidence = (doc: EvidenceDoc) => evidenceArchive(deps().evidence, deps().records)(doc);
export const archivedEvidence = (sha256: string) => findEvidence(deps().evidence, deps().records, sha256);
