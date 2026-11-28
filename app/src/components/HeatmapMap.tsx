"use client";
// Fetches the district outlines after the page loads and shows a tooltip for the hovered district.
import { useEffect, useState, type PointerEvent } from "react";
import { Arcs } from "./Arcs";

type HeatShape = { d: string; s: number; t: [string, string, string, string] };
type Data = { w: number; h: number; shapes: HeatShape[] };
type Tip = { x: number; y: number; flip: boolean; t: HeatShape["t"] };

export function HeatmapMap({ label }: { label: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  useEffect(() => {
    fetch("/api/heatmap")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(setData, () => setFailed(true));
  }, []);

  function move(e: PointerEvent<HTMLDivElement>) {
    const i = (e.target as Element).getAttribute("data-i");
    if (i === null || !data) return setTip(null);
    const box = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - box.left;
    setTip({ x, y: e.clientY - box.top, flip: x > box.width / 2, t: data.shapes[Number(i)].t });
  }

  if (failed)
    return (
      <div className="empty">
        <Arcs off />
        <p>The map could not load. The table below has the same numbers.</p>
      </div>
    );
  return (
    <div className="heat-svg" onPointerMove={move} onPointerLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${data?.w ?? 600} ${data?.h ?? 680}`} role="img" aria-label={label}>
        {data?.shapes.map((s, i) => <path key={i} d={s.d} className={`h${s.s}`} data-i={i} />)}
      </svg>
      {tip && (
        <div className="heat-tip" style={{ left: tip.x, top: tip.y, transform: tip.flip ? "translate(calc(-100% - 12px), -50%)" : undefined }} aria-hidden="true">
          <strong>{tip.t[0]}</strong>
          <span>{tip.t[1]}</span>
          <span>Last: {tip.t[2]}</span>
          <span>Premium: {tip.t[3]} of cover</span>
        </div>
      )}
    </div>
  );
}
