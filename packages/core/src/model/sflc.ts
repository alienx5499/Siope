// One SFLC.in tracker record page, read from the markdown Firecrawl returns. Pure: text in, page out.
import { parseIst } from "./tracker";

export type TrackerPage = {
  trackerId: string;
  url: string;
  state: string;
  districts: string[];
  /** Unix seconds; null when the page gives no readable window. */
  start: number | null;
  end: number | null;
  nature: string;
  network: string;
  status: string;
  published: string;
  durationHours: number | null;
  orderPdf: string | null;
  description: string;
};

const RECORD_URL = /^https:\/\/internetshutdowns\.in\/india-shutdowns\/(\d+)\/[^/]+\/?$/;

/** Tracker id of a record page URL, or null for any other URL. */
export function recordId(url: string): string | null {
  return url.match(RECORD_URL)?.[1] ?? null;
}

/** `| Label | value |` rows of the Shutdown Snapshot table. */
function tableRows(md: string): Map<string, string> {
  const rows = new Map<string, string>();
  for (const line of md.split("\n")) {
    const m = line.match(/^\|\s*([^|]+?)\s*\|\s*(.*?)\s*\|$/);
    if (m && !rows.has(m[1])) rows.set(m[1], m[2]);
  }
  return rows;
}

function time(text: string | undefined): number | null {
  const t = text?.replace(/<br>/g, " ").trim();
  if (!t || t === "-") return null;
  try {
    return parseIst(t);
  } catch {
    return null;
  }
}

/** "24 Jul 2026 12:00<br> -<br> 26 Jul 2026 10:00" to a window; either side may be missing. */
export function parseWindow(cell: string): { start: number | null; end: number | null } {
  const [a, b] = cell.split(/<br>\s*-\s*<br>/);
  const start = time(a);
  const end = time(b);
  return start !== null && end !== null && end <= start ? { start, end: null } : { start, end };
}

/** Link targets in a markdown cell; a URL may hold one level of parentheses, e.g. 130(TSTS)of2020.pdf. */
const links = (cell: string) => [...cell.matchAll(/\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g)].map((m) => m[1]);

export function parseTrackerMarkdown(md: string, url: string): TrackerPage {
  const trackerId = recordId(url);
  if (!trackerId) throw new Error(`not a tracker record URL: ${url}`);
  const rows = tableRows(md);
  const state = rows.get("State");
  if (!state) throw new Error(`tracker page ${trackerId} has no State row`);
  const hours = Number(rows.get("Duration (hours)"));
  return {
    trackerId,
    url,
    state,
    districts: (rows.get("District(s)") ?? "").split(",").map((d) => d.trim()).filter((d) => d && d !== "-"),
    ...parseWindow(rows.get("Shutdown Window") ?? ""),
    nature: rows.get("Nature") ?? "",
    network: rows.get("Network Affected") ?? "",
    status: rows.get("Status") ?? "",
    published: rows.get("Published Date") ?? "",
    durationHours: Number.isFinite(hours) && hours > 0 ? hours : null,
    orderPdf: links(rows.get("Source") ?? "").find((l) => /\.pdf$/i.test(l)) ?? null,
    description: rows.get("Description") ?? "",
  };
}
