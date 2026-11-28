"use client";
// The district table beside the map: filter by district or state, sort by days or by name. Picking a row
// selects the district on the map; a district picked on the map scrolls its row into view here.
import { useDeferredValue, useEffect, useRef, useState, type KeyboardEvent } from "react";

export type DistrictRow = { lgd: number; name: string; state: string; days: number; last: string; premium: string };
type Sort = "days" | "name";

export function HeatmapTable({ rows, selected, onSelect }: { rows: DistrictRow[]; selected: number | null; onSelect: (lgd: number) => void }) {
  const [sort, setSort] = useState<Sort>("days");
  const [query, setQuery] = useState("");
  const q = useDeferredValue(query.trim().toLowerCase());
  const scroller = useRef<HTMLDivElement>(null);

  const shown = rows
    .filter((r) => !q || r.name.toLowerCase().includes(q) || r.state.toLowerCase().includes(q))
    .sort((a, b) => (sort === "days" ? b.days - a.days : a.name.localeCompare(b.name)));

  // scroll only this panel (never the page) so the picked row is in view
  useEffect(() => {
    const box = scroller.current;
    const row = box?.querySelector<HTMLElement>(`tr[data-lgd="${selected}"]`);
    if (!box || !row) return;
    const head = box.querySelector("thead")?.getBoundingClientRect().height ?? 0;
    const b = box.getBoundingClientRect();
    const r = row.getBoundingClientRect();
    if (r.top < b.top + head || r.bottom > b.bottom) box.scrollTo({ top: box.scrollTop + r.top - b.top - head - 8 });
  }, [selected, sort, q]);

  function arrow(e: KeyboardEvent<HTMLButtonElement>) {
    const go = e.key === "ArrowDown" ? "nextElementSibling" : e.key === "ArrowUp" ? "previousElementSibling" : null;
    if (!go) return;
    e.preventDefault();
    (e.currentTarget.closest("tr")?.[go]?.querySelector("button") as HTMLButtonElement | null)?.focus();
  }

  const sortBtn = (s: Sort, label: string) => (
    <button type="button" className="sort" onClick={() => setSort(s)} aria-label={`${label}, sort by ${s === "days" ? "most days first" : "name"}`}>
      {label}
      <span aria-hidden="true">{sort === s ? " ↓" : ""}</span>
    </button>
  );

  return (
    <div className="heat-table">
      <label className="heat-search">
        <span className="sr-only">Filter by district or state</span>
        <input type="search" placeholder="Filter by district or state" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="heat-scroll" ref={scroller}>
        <table role="grid" aria-label={`Districts with a shutdown in the last five years, ${shown.length} shown`}>
          <thead>
            <tr>
              <th scope="col" aria-sort={sort === "name" ? "ascending" : "none"}>{sortBtn("name", "District")}</th>
              <th scope="col">State</th>
              <th scope="col" aria-sort={sort === "days" ? "descending" : "none"}>{sortBtn("days", "Days a year")}</th>
              <th scope="col">Last shutdown</th>
              <th scope="col">Premium</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.lgd} data-lgd={r.lgd} aria-selected={r.lgd === selected} onClick={() => onSelect(r.lgd)}>
                <th scope="row">
                  <button type="button" onClick={(e) => (e.stopPropagation(), onSelect(r.lgd))} onKeyDown={arrow}>{r.name}</button>
                </th>
                <td>{r.state}</td>
                <td className="num">{r.days.toFixed(1)}</td>
                <td className="num">{r.last}</td>
                <td className="num">{r.premium}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="heat-none">No listed district matches “{query.trim()}”.</p>}
      </div>
    </div>
  );
}
