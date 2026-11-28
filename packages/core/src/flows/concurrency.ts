// Runs `fn` over items with at most `limit` in flight; results keep input order.
export async function mapLimit<T, R>(items: readonly T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return out;
}

export type PollPlan = { firstMs: number; maxMs: number; timeoutMs: number };

/**
 * Calls `check` until it returns a value. Waits `firstMs` after the first miss and 1.5x longer after each
 * further miss, up to `maxMs`: a fast answer is seen fast and a slow one does not flood the RPC.
 * Returns undefined once `timeoutMs` has passed; errors from `check` propagate.
 */
export async function pollUntil<T>(check: () => Promise<T | undefined>, plan: PollPlan, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))): Promise<T | undefined> {
  const deadline = Date.now() + plan.timeoutMs;
  for (let wait = plan.firstMs; ; wait = Math.min(plan.maxMs, Math.round(wait * 1.5))) {
    const value = await check();
    if (value !== undefined) return value;
    if (Date.now() + wait > deadline) return undefined;
    await sleep(wait);
  }
}
