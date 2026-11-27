import { describe, expect, test } from "bun:test";
import { parseTrackerMarkdown, parseWindow, recordId } from "../src/model/sflc";
import { parseSnapshot } from "../src/model/tracker";
import { matchDistrict, normalise, publishedTs, span } from "../src/model/dataset";
import { orderFields, orderPriority } from "../src/model/order";

// Real Firecrawl markdown of tracker pages, scraped 28 Nov 2026 (SFLC.in, CC BY-NC-SA 4.0).
const md = (id: string) => Bun.file(new URL(`../../../fixtures/sflc/md/${id}.md`, import.meta.url)).text();
const URL_OF: Record<string, string> = {
  "1509": "https://internetshutdowns.in/india-shutdowns/1509/bihar-2026/",
  "1086": "https://internetshutdowns.in/india-shutdowns/1086/jammu-and-kashmir-2022",
  "1085": "https://internetshutdowns.in/india-shutdowns/1085/jharkhand-2022",
  "1045": "https://internetshutdowns.in/india-shutdowns/1045/jammu-and-kashmir-2020",
};
const page = async (id: string) => parseTrackerMarkdown(await md(id), URL_OF[id]);

describe("tracker markdown parser", () => {
  test("live Firecrawl markdown matches the saved HTML snapshot parse", async () => {
    const live = await page("1509");
    const snapshots = (await import("../../../fixtures/sflc/snapshots.json")).default as Record<string, string>;
    const saved = parseSnapshot(snapshots["1509"], "1509", URL_OF["1509"]);
    expect([live.state, live.districts, live.start, live.end]).toEqual([saved.state, saved.districts, saved.start, saved.end]);
  });

  test("reads every field of a modern record", async () => {
    const p = await page("1509");
    expect(p).toMatchObject({ trackerId: "1509", nature: "Preventive", network: "Mobile", status: "Ended", published: "24 Jul 2026", durationHours: 46 });
    expect(p.orderPdf).toStartWith("https://internetshutdowns.in/media/Muzaffarpur_IS_240726");
  });

  test("a window whose end equals its start has no end", async () => {
    const p = await page("1086");
    expect(p.start).not.toBeNull();
    expect(p.end).toBeNull();
    expect(p.durationHours).toBeNull(); // the page says -1
  });

  test("an ongoing or blank window is read as unknown, with several districts", async () => {
    expect((await page("1085")).end).toBeNull();
    expect((await page("1085")).districts).toEqual(["Koderma", "Chatra", "Giridih", "Hazaribagh"]);
    const old = await page("1045");
    expect([old.start, old.end, old.durationHours]).toEqual([null, null, 2]);
    expect(old.orderPdf).toBe("http://jkhome.nic.in/130(TSTS)of20200001.pdf");
  });

  test("window cells", () => {
    expect(parseWindow("-<br> -<br> Present")).toEqual({ start: null, end: null });
    expect(parseWindow("")).toEqual({ start: null, end: null });
  });

  test("record ids come only from record URLs", () => {
    expect(recordId(URL_OF["1045"])).toBe("1045");
    expect(recordId("https://internetshutdowns.in/india-shutdowns/")).toBeNull();
    expect(() => parseTrackerMarkdown("| State | X |", "https://example.com/1")).toThrow();
  });
});

describe("normalising to LGD districts", () => {
  test("names match within their state, tolerant of case and punctuation", () => {
    expect(matchDistrict("Bihar", "muzaffarpur").map((d) => d.lgd)).toEqual([208]);
    expect(matchDistrict("Bihar", "Saran (Chhapra)").map((d) => d.name)).toEqual(["Saran"]);
    expect(matchDistrict("Nowhere", "Muzaffarpur")).toEqual([]);
  });

  test("old spellings and moved districts go through the alias table", () => {
    expect(matchDistrict("Jammu and Kashmir", "Shupiyan").map((d) => d.name)).toEqual(["Shopian"]);
    expect(matchDistrict("Jammu and Kashmir", "Kargil").map((d) => d.state)).toEqual(["Ladakh"]);
  });

  test("a whole-state record covers every district of the state", () => {
    expect(matchDistrict("Manipur", "All districts").length).toBeGreaterThan(10);
  });

  test("unmatched names are reported and kept without a code", async () => {
    const misses: string[] = [];
    const row = normalise({ ...(await page("1509")), districts: ["Muzaffarpur", "Atlantis"] }, "ab", (_s, n) => misses.push(n));
    expect(row.districts).toEqual([{ name: "Muzaffarpur", lgd: 208 }, { name: "Atlantis", lgd: null }]);
    expect(misses).toEqual(["Atlantis"]);
    expect(row.stateLgd).toBe(10);
  });

  test("span falls back to published date and duration", () => {
    const from = publishedTs("03 Dec 2020")!;
    expect(new Date(from * 1000).toISOString()).toBe("2020-12-02T18:30:00.000Z");
    expect(span({ start: null, end: null, published: "03 Dec 2020", durationHours: 2 })).toEqual({ from, to: from + 7200 });
    expect(span({ start: null, end: null, published: "", durationHours: null })).toBeNull();
  });
});

describe("order PDFs", () => {
  const pdf = "GOVERNMENT OF BIHAR\nOrder No. 12/Home, dated 24.07.2026\nThe District Magistrate orders suspension of mobile internet.";

  test("fields are kept only when the PDF prints them; blanks and N/A become null", () => {
    const json = { document_type: "government order", order_number: " No. 12/Home ", issuing_authority: "N/A", order_date: "", window_start: "24 Jul 2026 12:00" };
    expect(orderFields(json, pdf)).toEqual({
      documentType: "government order",
      orderNumber: "No. 12/Home",
      authority: null,
      orderDate: null,
      statedStart: "24 Jul 2026 12:00",
      statedEnd: null,
    });
  });

  test("an invented order number is dropped, and a news article yields no order fields", () => {
    expect(orderFields({ document_type: "government order", order_number: "No. 123/Home-2026", issuing_authority: "District Magistrate" }, pdf)).toMatchObject({
      orderNumber: null,
      authority: "District Magistrate",
    });
    expect(orderFields({ document_type: "news article", order_number: "No. 12/Home" }, pdf).orderNumber).toBeNull();
  });

  test("demo districts first, then newest, only records with a PDF", () => {
    const rows = [
      { trackerId: "1", start: 100, orderPdf: "a.pdf" },
      { trackerId: "2", start: 300, orderPdf: "b.pdf" },
      { trackerId: "3", start: 200, orderPdf: null },
      { trackerId: "4", start: 50, orderPdf: "d.pdf" },
    ];
    expect(orderPriority(rows, new Set(["4"]), 2).map((r) => r.trackerId)).toEqual(["4", "2"]);
  });
});
