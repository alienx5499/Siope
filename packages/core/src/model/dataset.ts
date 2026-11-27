// Tracker pages normalised into dataset rows with LGD district codes. Pure.
import { DAY } from "./cover";
import { DISTRICTS, districtByName, type District } from "./districts";
import type { OrderRecord } from "./order";
import type { TrackerPage } from "./sflc";

export type DistrictRef = { name: string; lgd: number | null };

export type ShutdownRow = Omit<TrackerPage, "districts" | "description"> & {
  stateLgd: number | null;
  districts: DistrictRef[];
  /** sha256 of the raw tracker markdown this row was parsed from. */
  pageSha256: string;
  order?: OrderRecord;
};

const key = (s: string) => s.toLowerCase().replace(/&/g, "and").replace(/[^a-z]/g, "");
/**
 * Tracker spellings that differ from LGD names, renamed districts and districts split since the
 * record (`state|district` keys, both squashed). Grown from data/sflc/unmatched.json.
 */
const JK = "Jammu And Kashmir";
const ALIASES: Record<string, [state: string, ...districts: string[]]> = {
  "jammuandkashmir|shupiyan": [JK, "Shopian"],
  "jammuandkashmir|baramula": [JK, "Baramulla"],
  "jammuandkashmir|badgam": [JK, "Budgam"],
  "jammuandkashmir|bandipore": [JK, "Bandipora"],
  "jammuandkashmir|punch": [JK, "Poonch"],
  "jammuandkashmir|kargil": ["Ladakh", "Kargil"],
  "jammuandkashmir|lehladakh": ["Ladakh", "Leh Ladakh"],
  "ladakh|leh": ["Ladakh", "Leh Ladakh"],
  "rajasthan|jhunjhunun": ["Rajasthan", "Jhunjhunu"],
  "rajasthan|jalor": ["Rajasthan", "Jalore"],
  "rajasthan|chittaurgarh": ["Rajasthan", "Chittorgarh"],
  "rajasthan|dhaulpur": ["Rajasthan", "Dholpur"],
  "arunachalpradesh|itanagar": ["Arunachal Pradesh", "Papum Pare"],
  "assam|kamrupmetropolitan": ["Assam", "Kamrup Metro"],
  "assam|morigaon": ["Assam", "Marigaon"],
  "assam|hasao": ["Assam", "Dima Hasao"],
  "assam|mankachar": ["Assam", "South Salmara Mancachar"],
  "assam|anglong": ["Assam", "Karbi Anglong"],
  "assam|karimganj": ["Assam", "Sribhumi"],
  "meghalaya|jaintiahills": ["Meghalaya", "East Jaintia Hills", "West Jaintia Hills"],
  "meghalaya|garohills": ["Meghalaya", "East Garo Hills", "West Garo Hills", "North Garo Hills", "South Garo Hills", "South West Garo Hills"],
  "punjab|sahibzadaajitsinghnagar": ["Punjab", "S.A.S Nagar"],
  "punjab|firozpur": ["Punjab", "Ferozepur"],
  "punjab|srimuktasahib": ["Punjab", "Sri Muktsar Sahib"],
  "punjab|muktsar": ["Punjab", "Sri Muktsar Sahib"],
  "maharashtra|aurangabad": ["Maharashtra", "Chhatrapati Sambhajinagar"],
  "westbengal|bardhaman": ["West Bengal", "Paschim Bardhaman", "Purba Bardhaman"],
  "westbengal|pashchimmedinipur": ["West Bengal", "Paschim Medinipur"],
  "westbengal|kochbihar": ["West Bengal", "Cooch Behar"],
  "westbengal|hugli": ["West Bengal", "Hooghly"],
  "odisha|kendrapara": ["Odisha", "Kendrapada"],
  "odisha|balasore": ["Odisha", "Baleshwar"],
  "odisha|cuttack": ["Odisha", "Kataka"],
  "odisha|sundargarh": ["Odisha", "Sundaragada"],
  "gujarat|ahmadabad": ["Gujarat", "Ahmedabad"],
  "gujarat|dohad": ["Gujarat", "Dahod"],
  "gujarat|thedangs": ["Gujarat", "Dangs"],
  "gujarat|mehasana": ["Gujarat", "Mahesana"],
  "bihar|westchamparan": ["Bihar", "Pashchim Champaran"],
  "bihar|eastchamparan": ["Bihar", "Purbi Champaran"],
  "bihar|purbachamparan": ["Bihar", "Purbi Champaran"],
  "bihar|kaimur": ["Bihar", "Kaimur (Bhabua)"],
  "jharkhand|sahibganj": ["Jharkhand", "Sahebganj"],
  "jharkhand|eastsinghbhum": ["Jharkhand", "East Singhbum"],
  "delhi|centraldelhi": ["Delhi", "Central"],
  "delhi|eastdelhi": ["Delhi", "East"],
  "delhi|westdelhi": ["Delhi", "West"],
  "delhi|northdelhi": ["Delhi", "North"],
  "delhi|southdelhi": ["Delhi", "South"],
  "delhi|northeastdelhi": ["Delhi", "North East"],
  "delhi|northwestdelhi": ["Delhi", "North West"],
  "delhi|southwestdelhi": ["Delhi", "South West"],
  "uttarpradesh|lakhimpurkheri": ["Uttar Pradesh", "Kheri"],
  "uttarpradesh|faizabad": ["Uttar Pradesh", "Ayodhya"],
  "uttarpradesh|allahabad": ["Uttar Pradesh", "Prayagraj"],
  "haryana|gurgaon": ["Haryana", "Gurugram"],
  "haryana|mewat": ["Haryana", "Nuh"],
  "haryana|fatehbad": ["Haryana", "Fatehabad"],
  "telangana|asifabad": ["Telangana", "Kumuram Bheem Asifabad"],
  "tripura|dhalal": ["Tripura", "Dhalai"],
  "chhattisgarh|bametara": ["Chhattisgarh", "Bemetara"],
  "manipur|eastimphal": ["Manipur", "Imphal East"],
  "manipur|westimphal": ["Manipur", "Imphal West"],
  "andhrapradesh|godavari": ["Andhra Pradesh", "East Godavari", "West Godavari"],
  "tamilnadu|kanyakumari": ["Tamil Nadu", "Kanniyakumari"],
};
const STATE_ALIASES: Record<string, string> = { nctofdelhi: "delhi", uttrakhand: "uttarakhand" };
const stateByKey = new Map(DISTRICTS.map((d) => [key(d.state), { lgd: d.stateLgd, name: d.state }]));
const WHOLE_STATE = /^(all|entire|whole)\b|\ball districts\b|^state ?wide$/i;

export function stateOf(name: string): { lgd: number; name: string } | undefined {
  const k = key(name);
  return stateByKey.get(STATE_ALIASES[k] ?? k);
}

/** One tracker district name to LGD districts: exact, alias, or each part of "Saran (Chhapra)". */
export function matchDistrict(state: string, name: string): District[] {
  const st = stateOf(state);
  if (!st) return [];
  if (WHOLE_STATE.test(name.trim())) return DISTRICTS.filter((d) => d.stateLgd === st.lgd);
  const alias = ALIASES[`${key(st.name)}|${key(name)}`];
  if (alias) return alias.slice(1).flatMap((n) => districtByName(alias[0], n) ?? []);
  for (const t of [name, ...name.split(/[()/]| and /i)].filter((x) => x.trim())) {
    const d = districtByName(st.name, t.trim());
    if (d) return [d];
  }
  return [];
}

export function normalise(page: TrackerPage, pageSha256: string, unmatched: (state: string, name: string) => void): ShutdownRow {
  const { description: _d, districts, ...rest } = page;
  const refs = districts.flatMap((name): DistrictRef[] => {
    const found = matchDistrict(page.state, name);
    if (found.length === 0) unmatched(page.state, name);
    return found.length === 0 ? [{ name, lgd: null }] : found.map((d) => ({ name: d.name, lgd: d.lgd }));
  });
  return { ...rest, stateLgd: stateOf(page.state)?.lgd ?? null, districts: refs, pageSha256 };
}

/** "24 Jul 2026" (published date) to unix seconds at IST midnight, or null. */
export function publishedTs(text: string): number | null {
  const t = Date.parse(`${text} 00:00 GMT+0530`);
  return Number.isFinite(t) ? t / 1000 : null;
}

/** When a row's shutdown started and ended, best effort: window, else published date + duration, else one day. */
export function span(r: Pick<ShutdownRow, "start" | "end" | "published" | "durationHours">): { from: number; to: number } | null {
  const from = r.start ?? publishedTs(r.published);
  if (from === null) return null;
  const to = r.end ?? from + (r.durationHours ? r.durationHours * 3600 : DAY);
  return { from, to: Math.max(to, from + 1) };
}
