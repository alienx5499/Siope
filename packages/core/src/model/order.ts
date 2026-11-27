// A government order behind a shutdown: the fields we read from its PDF, and its byte hash.
// No example values in the descriptions: a model copies them when the document has no such field.
export const ORDER_SCHEMA = {
  type: "object",
  properties: {
    document_type: { type: "string", enum: ["government order", "news article", "other"], description: "What this document is" },
    order_number: { type: "string", description: "Order or memo number exactly as printed; empty if none is printed" },
    issuing_authority: { type: "string", description: "Office or officer that issued the order, exactly as printed; empty if none" },
    order_date: { type: "string", description: "Date the order was signed, as printed; empty if none" },
    window_start: { type: "string", description: "When the suspension starts, as printed; empty if not stated" },
    window_end: { type: "string", description: "When the suspension ends, as printed; empty if not stated" },
  },
  required: ["document_type"],
} as const;

export type OrderFields = {
  documentType: string;
  orderNumber: string | null;
  authority: string | null;
  orderDate: string | null;
  statedStart: string | null;
  statedEnd: string | null;
};

export type OrderRecord = OrderFields & { trackerId: string; pdfUrl: string; pdfSha256: string; bytes: number };

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");
const text = (v: unknown) => (typeof v === "string" && v.trim() && !/^(n\/?a|none|null|unknown)$/i.test(v.trim()) ? v.trim() : null);

/**
 * Firecrawl's JSON for an order, cleaned. A field is kept only if its text appears in the PDF's own
 * markdown (ignoring case, spaces and punctuation), so an extracted value the document does not
 * contain is dropped instead of shown. Dates are free text in the PDF, so they are kept as read.
 */
export function orderFields(json: unknown, markdown: string): OrderFields {
  const j = (json ?? {}) as Record<string, unknown>;
  const body = squash(markdown);
  const printed = (v: unknown) => {
    const t = text(v);
    return t && body.includes(squash(t)) ? t : null;
  };
  const documentType = text(j.document_type) ?? "other";
  const isOrder = documentType === "government order";
  return {
    documentType,
    orderNumber: isOrder ? printed(j.order_number) : null,
    authority: isOrder ? printed(j.issuing_authority) : null,
    orderDate: isOrder ? text(j.order_date) : null,
    statedStart: isOrder ? text(j.window_start) : null,
    statedEnd: isOrder ? text(j.window_end) : null,
  };
}

/** Which records get their order read first: demo districts, then the most recent. */
export function orderPriority<T extends { trackerId: string; start: number | null; orderPdf: string | null }>(
  rows: readonly T[],
  demoIds: ReadonlySet<string>,
  cap: number,
): T[] {
  return rows
    .filter((r) => r.orderPdf)
    .sort((a, b) => Number(demoIds.has(b.trackerId)) - Number(demoIds.has(a.trackerId)) || (b.start ?? 0) - (a.start ?? 0))
    .slice(0, cap);
}
