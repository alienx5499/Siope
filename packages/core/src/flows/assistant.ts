// Server tools for the voice assistant. Reads are cached by the adapters; nothing here signs.
import { quote, type PoolTerms } from "../model/cover";
import { districtTerms } from "../model/risk";
import { districtByCode, districtByName, type District } from "../model/districts";
import { formatTusdc, toMicro } from "../model/money";
import { istDate } from "../model/card/format";
import { buyTxSummary } from "../model/voice";
import type { CoverReader, TxBuilder } from "./interfaces";

/** `riskDaysPerYear`: shutdown-days per year by LGD district (data/sflc/risk.json); it sets each district's premium. */
export type AssistantDeps = { reader: CoverReader; tx: TxBuilder; terms: PoolTerms; riskDaysPerYear: Readonly<Record<number, number>>; now: () => number };

function findDistrict(q: string | number): District {
  const d = typeof q === "number" ? districtByCode(q) : findByName(q);
  if (!d) throw new Error(`Unknown district: ${q}. Use an LGD code or "District, State".`);
  return d;
}

function findByName(q: string): District | undefined {
  const [name, state] = q.split(",").map((s) => s.trim());
  if (state) return districtByName(state, name);
  const code = Number(name);
  return Number.isInteger(code) ? districtByCode(code) : undefined;
}

export async function policyStatus(deps: AssistantDeps, wallet: string) {
  const policies = await deps.reader.policiesOf(wallet);
  return policies.map((p) => ({
    policy: p.address,
    serial: p.serial,
    district: districtByCode(p.districtCode)?.name ?? String(p.districtCode),
    status: p.status,
    window: `${istDate(p.startTs)} to ${istDate(p.endTs)}`,
    dailyCover: `${formatTusdc(p.dailyCover)} tUSDC`,
    paidDays: p.paidDays,
  }));
}

export async function districtEvents(deps: AssistantDeps, district: string | number) {
  const d = findDistrict(district);
  const events = await deps.reader.events();
  return events
    .filter((e) => e.districtCode === d.lgd)
    .map((e) => ({ event: e.address, from: istDate(e.startTs), to: istDate(e.endTs), confirmed: e.confirmed, replay: e.replay }));
}

export function quoteCover(deps: AssistantDeps, input: { district: string | number; days: number; dailyCover: number }) {
  const d = findDistrict(input.district);
  const terms = districtTerms(deps.terms, deps.riskDaysPerYear, d.lgd);
  const q = quote(terms, toMicro(input.dailyCover), input.days, deps.now());
  return {
    district: `${d.name}, ${d.state}`,
    premium: `${formatTusdc(q.premium)} tUSDC`,
    premiumRate: `${terms.premiumBps / 100}% of the cover, from ${deps.riskDaysPerYear[d.lgd]?.toFixed(1) ?? "0"} shutdown days a year here (last 5 years)`,
    maxPayout: `${formatTusdc(q.maxPayout)} tUSDC`,
    starts: istDate(q.startsAt),
    ends: istDate(q.endsAt),
  };
}

export async function buildBuyTx(
  deps: AssistantDeps,
  input: { wallet: string; district: string | number; days: number; dailyCover: number },
) {
  const d = findDistrict(input.district);
  const dailyCover = toMicro(input.dailyCover);
  const q = quote(districtTerms(deps.terms, deps.riskDaysPerYear, d.lgd), dailyCover, input.days, deps.now());
  const built = await deps.tx.buyPolicy({ holder: input.wallet, districtCode: d.lgd, stateCode: d.stateLgd, days: input.days, dailyCover });
  const summary = buyTxSummary({ district: d.name, days: input.days, dailyCover, premium: q.premium, startsAt: istDate(q.startsAt) });
  return { ...built, summary, signedBy: "nobody yet: the wallet owner signs" };
}
