// Shutdown records from the SFLC.in tracker. Parsing is pure: text in, record out.
export type ShutdownRecord = {
  trackerId: string;
  state: string;
  districts: string[];
  /** Unix seconds. */
  start: number;
  end: number;
  orderRef: string | null;
  sourceUrl: string;
};

const MONTHS: Record<string, number> = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11,
};
const IST_OFFSET_SECS = 5.5 * 3600;

/** "24 Jul 2026 12:00" in IST to unix seconds. */
export function parseIst(text: string): number {
  const m = text.trim().match(/^(\d{1,2}) ([A-Za-z]{3})\w* (\d{4}) (\d{1,2}):(\d{2})$/);
  const month = m ? MONTHS[m[2].toLowerCase()] : undefined;
  if (!m || month === undefined) throw new Error(`unreadable tracker time: ${text}`);
  const utc = Date.UTC(Number(m[3]), month, Number(m[1]), Number(m[4]), Number(m[5])) / 1000;
  return utc - IST_OFFSET_SECS;
}

/** Visible text of a tracker page, one item per line. This text is the evidence snapshot. */
export function htmlToSnapshot(html: string): string {
  const body = html
    .replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "\n")
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&nbsp;/g, " ");
  return body
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .join("\n");
}

function after(lines: string[], label: string): string {
  const i = lines.indexOf(label);
  if (i < 0 || i + 1 >= lines.length) throw new Error(`tracker page has no "${label}"`);
  return lines[i + 1];
}

/** Reads the "Shutdown Snapshot" block of one tracker record page. */
export function parseSnapshot(snapshot: string, trackerId: string, sourceUrl: string): ShutdownRecord {
  const lines = snapshot.split("\n");
  const w = lines.indexOf("Shutdown Window");
  if (w < 0 || lines[w + 2] !== "-") throw new Error("tracker page has no shutdown window");
  return {
    trackerId,
    state: after(lines, "State"),
    districts: after(lines, "District(s)").split(",").map((d) => d.trim()).filter(Boolean),
    start: parseIst(lines[w + 1]),
    end: parseIst(lines[w + 3]),
    orderRef: lines.includes("Order PDF") ? "Order PDF linked on tracker page" : null,
    sourceUrl,
  };
}
