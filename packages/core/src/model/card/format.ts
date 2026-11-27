// Display helpers shared by the card and the app. Deterministic: no locale or timezone lookups.
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const IST = 5.5 * 3600;

/** "28 Nov 2026" in IST. */
export function istDate(unix: number): string {
  const d = new Date((unix + IST) * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** "28 Nov 2026, 14:06 IST". */
export function istDateTime(unix: number): string {
  const d = new Date((unix + IST) * 1000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return `${istDate(unix)}, ${hh}:${mm} IST`;
}

export function shortId(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function serial(n: number): string {
  return `No. ${String(n).padStart(6, "0")}`;
}

export function escapeXml(s: string): string {
  return s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);
}
