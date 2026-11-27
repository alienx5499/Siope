// Firecrawl JSON extraction of a tracker record page: the schema it fills and the record it becomes.
import { parseIst, type ShutdownRecord } from "./tracker";

export const SHUTDOWN_SCHEMA = {
  type: "object",
  properties: {
    state: { type: "string" },
    district: { type: "string", description: "District names, comma separated, as listed under District(s)" },
    start: { type: "string", description: "Shutdown window start, e.g. 24 Jul 2026 12:00" },
    end: { type: "string", description: "Shutdown window end, e.g. 26 Jul 2026 10:00" },
    order_ref: { type: "string", description: "Link or reference of the government order, if any" },
    source_url: { type: "string" },
  },
  required: ["state", "district", "start", "end"],
} as const;

export type Extracted = { state: string; district: string; start: string; end: string; order_ref?: string; source_url?: string };

export function recordFromExtraction(id: string, url: string, j: Extracted): ShutdownRecord {
  const record = {
    trackerId: id,
    state: j.state.trim(),
    districts: j.district.split(",").map((d) => d.trim()).filter(Boolean),
    start: parseIst(j.start),
    end: parseIst(j.end),
    orderRef: j.order_ref?.trim() || null,
    sourceUrl: url,
  };
  if (record.end <= record.start || record.districts.length === 0) throw new Error(`extraction for ${id} is incomplete`);
  return record;
}
