// Reads that span both pools: the pages and the voice assistant's tools share these, so they always agree.
import type { CoverReader, EventView, PolicyView } from "./interfaces";

export type PoolName = "main" | "demo";
export type Pools = Readonly<Record<PoolName, CoverReader>>;
export type InPool<T> = T & { poolName: PoolName };

const NAMES: readonly PoolName[] = ["main", "demo"];

async function across<T>(pools: Pools, read: (r: CoverReader) => Promise<T[]>): Promise<InPool<T>[]> {
  const rows = await Promise.all(NAMES.map(async (poolName) => (await read(pools[poolName])).map((row) => ({ ...row, poolName }))));
  return rows.flat();
}

/** A holder's policies in the main pool and the demo pool, newest cover window first. */
export async function policiesAcrossPools(pools: Pools, holder: string): Promise<InPool<PolicyView>[]> {
  return (await across(pools, (r) => r.policiesOf(holder))).sort((a, b) => b.startTs - a.startTs);
}

/** Every event in both pools, newest first. Replays carry `replay: true` from the chain. */
export async function eventsAcrossPools(pools: Pools): Promise<InPool<EventView>[]> {
  return (await across(pools, (r) => r.events())).sort((a, b) => b.startTs - a.startTs);
}
