// Server tools for the voice assistant. Reads are cached by the adapters; nothing here signs.
import { quote, type PoolTerms } from "../model/cover";
import { districtTerms } from "../model/risk";
import { districtByCode, districtByName, type District } from "../model/districts";
import { formatTusdc, toMicro } from "../model/money";
import { istDate } from "../model/card/format";
import { buyTxSummary } from "../model/voice";
import { cardStatus } from "../model/card/status";
import type { TxBuilder } from "./interfaces";
import { eventsAcrossPools, policiesAcrossPools, type Pools } from "./lookup";

/**
 * `pools`: readers for the main and the demo pool (the tools look in both).
 * `terms` and `tx`: the pool the assistant quotes and sells in.
 * `riskDaysPerYear`: shutdown-days per year by LGD district (data/sflc/risk.json); it sets each district's premium.
 */
export type AssistantDeps = { pools: Pools; tx: TxBuilder; terms: PoolTerms; riskDaysPerYear: Readonly<Record<number, number>>; now: () => number };

/** Most rows a tool returns: the agent reads them aloud and the LLM context stays small. */
export const MAX_TOOL_ROWS = 8;

function bounded<T>(rows: T[]) {
  return { shown: Math.min(rows.length, MAX_TOOL_ROWS), total: rows.length, rows: rows.slice(0, MAX_TOOL_ROWS) };
}

const POOL_LABEL = { main: "main pool", demo: "demo pool" } as const;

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
  const policies = await policiesAcrossPools(deps.pools, wallet);
  const now = deps.now();
  const { rows, ...count } = bounded(policies);
  return {
    ...count,
    policies: rows.map((p) => {
      const district = districtByCode(p.districtCode)?.name ?? String(p.districtCode);
      const status = cardStatus(p, now);
      const window = `${istDate(p.startTs)} to ${istDate(p.endTs)}`;
      return {
        policy: p.address,
        serial: p.serial,
        pool: POOL_LABEL[p.poolName],
        district,
        status,
        window,
        dailyCover: `${formatTusdc(p.dailyCover)} tUSDC`,
        paidDays: p.paidDays,
        text: `Policy ${p.serial}, ${district}, ${POOL_LABEL[p.poolName]}: ${status}, ${window}, ${formatTusdc(p.dailyCover)} tUSDC a day, ${p.paidDays} of ${p.days} days paid.`,
      };
    }),
  };
}

export async function districtEvents(deps: AssistantDeps, district: string | number) {
  const d = findDistrict(district);
  const events = (await eventsAcrossPools(deps.pools)).filter((e) => e.districtCode === d.lgd);
  const { rows, ...count } = bounded(events);
  return {
    ...count,
    district: `${d.name}, ${d.state}`,
    events: rows.map((e) => {
      const kind = e.replay ? "REPLAY" : "LIVE";
      const state = e.confirmed ? "confirmed by both attestors" : "waiting for the second attestor";
      const what = e.replay ? "REPLAY, a past order run again in the demo pool" : `published order, ${POOL_LABEL[e.poolName]}`;
      return {
        event: e.address,
        kind,
        pool: POOL_LABEL[e.poolName],
        from: istDate(e.startTs),
        to: istDate(e.endTs),
        confirmed: e.confirmed,
        text: `${what}: ${istDate(e.startTs)} to ${istDate(e.endTs)}, ${state}.`,
      };
    }),
  };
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
