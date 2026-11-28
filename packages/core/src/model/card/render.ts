// Policy NFT card: a pure function from a view-model to a 1024 x 1024 SVG string.
// The artwork is the hero; text, serial, stamp, seal and QR sit on a quiet band over its calm bottom quarter.
import { formatTusdc } from "../money";
import { escapeXml, istDate, serial, shortId } from "./format";
import { qrPath } from "./qr";
import { sealSvg } from "./seal";

export type CardStatus = "active" | "paid" | "expired";

export type PolicyCard = {
  policy: string;
  serial: number;
  district: string;
  state: string;
  windowStart: number;
  windowEnd: number;
  dailyCover: bigint;
  status: CardStatus;
  paid?: { amount: bigint; at: number };
  verifyUrl: string;
  /** URL or data URI of the artwork; empty draws the placeholder. */
  artHref: string;
};

export const INK = "#1d1b18";
export const PAPER = "#f4efe6";
export const SEAL = "#a8322a";
export const MUTED = "#8a857c";

const S = 1024;
const BAND_Y = 768;
const QR = 144;
const SERIF = "Georgia, 'Times New Roman', serif";
const MONO = "'SF Mono', Menlo, Consolas, monospace";

function art(href: string): string {
  if (href) return `<image href="${escapeXml(href)}" x="0" y="0" width="${S}" height="${S}" preserveAspectRatio="xMidYMid slice"/>`;
  return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9d2c3"/><stop offset="1" stop-color="#b9b09d"/></linearGradient></defs><rect width="${S}" height="${S}" fill="url(#g)"/><path d="M0 560 C 220 500, 380 610, 560 540 S 880 470, 1024 520 L1024 1024 L0 1024 Z" fill="#a39a86" opacity="0.6"/>`;
}

function text(x: number, y: number, size: number, body: string, opts: { family?: string; fill?: string; anchor?: string; weight?: number; spacing?: number } = {}): string {
  const { family = SERIF, fill = INK, anchor = "start", weight = 400, spacing = 0 } = opts;
  return `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}" letter-spacing="${spacing}">${escapeXml(body)}</text>`;
}

/** Long district names shrink so they never run into the stamp column. */
function districtSize(name: string): number {
  return name.length > 18 ? Math.max(24, Math.floor((40 * 18) / name.length)) : 40;
}

// Middle column of the band: serial, status stamp, seal.
const MID = 660;

function stamp(card: PolicyCard): string {
  const x = MID;
  const y = 866;
  if (card.status === "paid" && card.paid) {
    return `<g transform="rotate(-6 ${x} ${y})"><rect x="${x - 92}" y="${y - 34}" width="184" height="60" fill="none" stroke="${SEAL}" stroke-width="3" rx="4"/>${text(x, y + 2, 30, "PAID", { fill: SEAL, anchor: "middle", weight: 700, spacing: 6 })}${text(x, y + 20, 13, `${formatTusdc(card.paid.amount)} tUSDC · ${istDate(card.paid.at)}`, { fill: SEAL, anchor: "middle" })}</g>`;
  }
  const label = card.status === "expired" ? "EXPIRED" : "ACTIVE";
  const color = card.status === "expired" ? MUTED : INK;
  return `<g><rect x="${x - 82}" y="${y - 30}" width="164" height="46" fill="none" stroke="${color}" stroke-width="2" rx="4"/>${text(x, y + 2, 22, label, { fill: color, anchor: "middle", weight: 700, spacing: 5 })}</g>`;
}

export function renderCard(card: PolicyCard): string {
  const expired = card.status === "expired";
  const qx = S - 40 - QR;
  const qy = S - 40 - QR;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${S} ${S}" width="${S}" height="${S}">`,
    `<rect width="${S}" height="${S}" fill="${PAPER}"/>`,
    `<g${expired ? ' opacity="0.55"' : ""}>${art(card.artHref)}</g>`,
    `<rect x="0" y="${BAND_Y}" width="${S}" height="${S - BAND_Y}" fill="${PAPER}" opacity="0.9"/>`,
    `<rect x="40" y="${BAND_Y}" width="${S - 80}" height="1.5" fill="${INK}" opacity="0.5"/>`,
    text(40, BAND_Y + 42, 16, "SIOPE", { spacing: 6, weight: 700 }),
    text(40, BAND_Y + 90, districtSize(card.district), card.district),
    text(40, BAND_Y + 120, 20, card.state, { fill: MUTED }),
    text(40, BAND_Y + 160, 18, `Cover ${istDate(card.windowStart)} to ${istDate(card.windowEnd)}`),
    text(40, BAND_Y + 188, 18, `${formatTusdc(card.dailyCover)} tUSDC a day · policy ${shortId(card.policy)}`),
    text(40, BAND_Y + 224, 13, "Devnet prototype · test USDC, no value", { fill: MUTED, spacing: 1 }),
    text(MID, BAND_Y + 42, 17, serial(card.serial), { family: MONO, anchor: "middle", spacing: 1 }),
    stamp(card),
    sealSvg(card.policy, MID, BAND_Y + 196, 34, SEAL),
    `<rect x="${qx - 12}" y="${qy - 12}" width="${QR + 24}" height="${QR + 24}" fill="#ffffff" rx="6"/>`,
    `<path d="${qrPath(card.verifyUrl, qx, qy, QR)}" fill="${INK}"/>`,
    "</svg>",
  ].join("");
}
