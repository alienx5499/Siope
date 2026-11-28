"use client";
// Holds the one selected district shared by the map and the table, and says it out loud for screen readers.
import { useEffect, useMemo, useState } from "react";
import { HeatmapMap, type HeatShape } from "./HeatmapMap";
import { HeatmapTable, type DistrictRow } from "./HeatmapTable";

export function HeatmapPanel({ rows, label }: { rows: DistrictRow[]; label: string }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [shapes, setShapes] = useState<HeatShape[]>([]);
  const byLgd = useMemo(() => new Map(shapes.map((s) => [s.l, s])), [shapes]);

  useEffect(() => {
    if (selected === null) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setSelected(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [selected]);

  const t = selected !== null ? byLgd.get(selected)?.t : undefined;
  const row = rows.find((r) => r.lgd === selected);
  const said = selected === null ? "" : t ? `Selected ${t[0]}. ${t[1]}. Last: ${t[2]}. Premium ${t[3]} of cover.` : row ? `Selected ${row.name}, ${row.state}.` : "";

  return (
    <div className="heat-panel">
      <HeatmapMap label={label} selected={selected} onSelect={setSelected} onLoad={setShapes} order={rows} />
      <HeatmapTable rows={rows} selected={selected} onSelect={setSelected} />
      <p className="sr-only" aria-live="polite">{said}</p>
    </div>
  );
}
