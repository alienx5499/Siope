// View-models for pages and API routes: chain state in, plain display data out.
import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isAddress } from "@solana/kit";
import type { EventView, PolicyView } from "@siope/core/flows/interfaces";
import type { CardStatus, PolicyCard } from "@siope/core/card";
import { districtByCode } from "@siope/core/model/districts";
import { formatTusdc } from "@siope/core/model/money";
import { deployed, deps, SNAPSHOTS } from "./deps";
import { trackerForPageHash } from "./dataset";
import { parseSnapshot } from "@siope/core/model/tracker";
import { sha256, toHex } from "@siope/core/model/evidence";
import { istDate } from "@siope/core/model/card/format";
import { cardStatus, cardVersion } from "@siope/core/model/card/status";
import { eventsAcrossPools, type InPool, type PoolName } from "@siope/core/flows/lookup";

export const APP_URL = process.env.APP_URL ?? "https://siope.vercel.app";

export type PoolStats = { liquidity: string; exposure: string; policies: number; demo: boolean; waitingHours: number };

export async function poolStats(which: PoolName): Promise<PoolStats> {
  const p = await deps().readers[which].poolState();
  return {
    liquidity: formatTusdc(p.totalLiquidity),
    exposure: formatTusdc(p.totalExposure),
    policies: Number(p.policyCount),
    demo: p.terms.demo,
    waitingHours: Number(p.terms.waitingSecs) / 3600,
  };
}

export type EventRow = InPool<EventView> & { district: string; state: string };

/** Events of both pools, newest first: the same query the voice assistant's district_events tool uses. */
async function allEventRows(): Promise<EventRow[]> {
  const events = await eventsAcrossPools(deps().readers);
  return events.map((e) => {
    const d = districtByCode(e.districtCode);
    return { ...e, district: d?.name ?? String(e.districtCode), state: d?.state ?? "" };
  });
}

export async function eventRows(which: PoolName): Promise<EventRow[]> {
  return (await allEventRows()).filter((e) => e.poolName === which);
}

/** Finds a policy in either pool: one account read, the pool comes from the account itself. Other accounts and pools answer null. */
export async function findPolicy(address: string): Promise<{ policy: PolicyView; pool: PoolName } | null> {
  if (!isAddress(address)) return null;
  const p = await deps().readers.demo.policy(address);
  const { pools } = deployed();
  const pool = p?.pool === pools.demo ? "demo" : p?.pool === pools.main ? "main" : null;
  return p && pool ? { policy: p, pool } : null;
}

/** The card's status and the version its image URLs carry, read now (a window can end without a transaction). */
export function cardState(p: PolicyView): { status: CardStatus; version: string } {
  const now = Math.floor(Date.now() / 1000);
  return { status: cardStatus(p, now), version: cardVersion(p, now) };
}

export async function cardFor(p: PolicyView, paid?: { amount: bigint; at: number }): Promise<PolicyCard> {
  const d = districtByCode(p.districtCode);
  const { status } = cardState(p);
  return {
    policy: p.address,
    serial: p.serial,
    district: d?.name ?? `District ${p.districtCode}`,
    state: d?.state ?? "",
    windowStart: p.startTs,
    windowEnd: p.endTs,
    dailyCover: p.dailyCover,
    status,
    paid,
    verifyUrl: `${APP_URL}/policy/${p.address}`,
    artHref: await artDataUri(),
  };
}

export async function poolTerms(which: PoolName): Promise<import("@siope/core/model/cover").PoolTerms> {
  const t = (await deps().readers[which].poolState()).terms;
  return {
    premiumBps: t.premiumBps,
    maxExposureBps: t.maxExposureBps,
    maxDaysPerEvent: t.maxDaysPerEvent,
    waitingSecs: Number(t.waitingSecs),
    claimGraceSecs: Number(t.claimGraceSecs),
    demo: t.demo,
  };
}

export function replayOptions() {
  return Object.entries(SNAPSHOTS).map(([id, text]) => {
    const r = parseSnapshot(text, id, "");
    return { trackerId: id, label: r.state, districts: r.districts.join(", "), window: istDate(r.start), hours: Math.round((r.end - r.start) / 3600) };
  });
}

let hashIndex: Promise<Map<string, string>> | null = null;

/** Which tracker record produced this evidence hash: a saved snapshot (fixture mode) or a dataset page (Firecrawl). */
export function trackerForHash(hex: string): Promise<string | undefined> {
  hashIndex ??= Promise.all(Object.entries(SNAPSHOTS).map(async ([id, t]) => [toHex(await sha256(t)), id] as const)).then((rows) => new Map(rows));
  return hashIndex.then((m) => m.get(hex) ?? trackerForPageHash(hex));
}

export async function findEvent(address: string): Promise<EventRow | null> {
  return (await allEventRows()).find((e) => e.address === address) ?? null;
}

let art: Promise<string> | null = null;

/**
 * The card art embedded as a data URI: an SVG shown through <img> cannot load external images.
 * card-art.jpg is a 1024 px copy of the art.webp master: the card is 1024 px and resvg (PNG snapshots) cannot decode WebP.
 */
export function artDataUri(): Promise<string> {
  art ??= readFile(join(process.cwd(), "public", "nft", "card-art.jpg")).then(
    (b) => `data:image/jpeg;base64,${b.toString("base64")}`,
    () => "", // no art yet: the renderer draws its calm placeholder
  );
  return art;
}
