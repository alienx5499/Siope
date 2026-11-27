// Reads the government order behind each shutdown record: hash the PDF bytes, then extract fields.
import { toHex } from "../model/evidence";
import { orderFields, orderPriority, type OrderRecord } from "../model/order";
import type { DocumentReader, Log, TextCache } from "./interfaces";

export type OrderDeps = { reader: DocumentReader; cache: TextCache; log: Log; download: (url: string) => Promise<Uint8Array> };

type Row = { trackerId: string; start: number | null; orderPdf: string | null; demo?: boolean };

export async function sha256Bytes(bytes: Uint8Array): Promise<string> {
  return toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)));
}

/** Up to `cap` orders, demo districts first then newest; cached orders are skipped, so reruns are free. */
export async function readOrders(deps: OrderDeps, rows: readonly Row[], cap: number): Promise<OrderRecord[]> {
  const have = new Set(await deps.cache.keys());
  const demo = new Set(rows.filter((r) => r.demo).map((r) => r.trackerId));
  const todo = orderPriority(rows, demo, cap).filter((r) => !have.has(r.trackerId));
  deps.log.info("orders", { withPdf: rows.filter((r) => r.orderPdf).length, cap, cached: have.size, toRead: todo.length });
  const out: OrderRecord[] = [];
  for (const r of todo) {
    try {
      const bytes = await deps.download(r.orderPdf!);
      const pdfSha256 = await sha256Bytes(bytes);
      const { json, markdown } = await deps.reader.read(bytes, `${r.trackerId}.pdf`);
      const order: OrderRecord = { trackerId: r.trackerId, pdfUrl: r.orderPdf!, pdfSha256, bytes: bytes.length, ...orderFields(json, markdown) };
      await deps.cache.put(r.trackerId, JSON.stringify(order));
      out.push(order);
    } catch (e) {
      deps.log.info("order skipped", { id: r.trackerId, reason: (e as Error).message.split("\n")[0] });
    }
  }
  return out;
}
