"use client";
// The district map: fetches the outlines after the page loads, shows a tooltip for the hovered or selected
// district and outlines the selected one in seal red. Keyboard: arrows walk the listed districts, Enter picks.
import { memo, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Arcs } from "./Arcs";
import { LogoLoader } from "./LogoLoader";

export type HeatShape = { l: number; d: string; s: number; t: [string, string, string, string] };
type Data = { w: number; h: number; shapes: HeatShape[]; states: string; nation: string };
type Props = { label: string; selected: number | null; onSelect: (lgd: number | null) => void; onLoad: (s: HeatShape[]) => void; order: { lgd: number }[] };

// The outlines never change after load, so hover and selection updates skip re-rendering 780 paths.
const Districts = memo(function Districts({ data }: { data: Data }) {
  return (
    <>
      {data.shapes.map((s, i) => <path key={i} d={s.d} className={`h${s.s}`} data-i={i} />)}
      <path className="states" d={data.states} />
      <path className="nation" d={data.nation} />
    </>
  );
});

export function HeatmapMap({ label, selected, onSelect, onLoad, order }: Props) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const selRef = useRef<SVGPathElement>(null);

  useEffect(() => {
    fetch("/api/heatmap")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then(
        (d: Data) => {
          setData(d);
          onLoad(d.shapes);
        },
        () => setFailed(true),
      );
  }, [onLoad]);

  const index = (lgd: number | null) => (lgd === null || !data ? -1 : data.shapes.findIndex((s) => s.l === lgd));
  const sel = data?.shapes[index(selected)];
  const cur = data?.shapes[index(cursor)];
  const hov = hover !== null ? data?.shapes[hover] : undefined;
  const shown = hov ?? sel;

  // the tooltip sits in % of the map, so it stays put when the page resizes; set outside React
  function place(xPct: number, yPct: number) {
    const tip = tipRef.current;
    if (!tip) return;
    tip.style.left = `${xPct}%`;
    tip.style.top = `${yPct}%`;
    tip.style.transform = `translate(${xPct > 50 ? "calc(-100% - 14px)" : "14px"}, -50%)`;
  }

  // with no pointer on the map, the tooltip points at the selected district
  useLayoutEffect(() => {
    if (hover !== null || !selRef.current || !data) return;
    const b = selRef.current.getBBox();
    place(((b.x + b.width / 2) / data.w) * 100, ((b.y + b.height / 2) / data.h) * 100);
  }, [hover, selected, data]);

  function move(e: PointerEvent<HTMLDivElement>) {
    const i = (e.target as Element).getAttribute("data-i");
    setHover(i === null ? null : Number(i));
    const box = e.currentTarget.getBoundingClientRect();
    if (i !== null) place(((e.clientX - box.left) / box.width) * 100, ((e.clientY - box.top) / box.height) * 100);
  }

  function key(e: KeyboardEvent<SVGSVGElement>) {
    const step = ({ ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 } as Record<string, number>)[e.key];
    if (step && order.length) {
      e.preventDefault();
      const at = order.findIndex((r) => r.lgd === (cursor ?? selected));
      setCursor(order[(at + step + order.length) % order.length].lgd);
    } else if ((e.key === "Enter" || e.key === " ") && cursor !== null) {
      e.preventDefault();
      onSelect(cursor);
    }
  }

  if (failed)
    return (
      <div className="empty heat-map">
        <Arcs off />
        <p>The map could not load. The table has the same numbers.</p>
      </div>
    );
  const w = data?.w ?? 600;
  const h = data?.h ?? 686;
  return (
    <div className="heat-svg heat-map" style={{ aspectRatio: `${w} / ${h}` }} onPointerMove={move} onPointerLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        role="img"
        aria-label={`${label} Arrow keys move between the listed districts; Enter selects one.`}
        tabIndex={0}
        onKeyDown={key}
        onBlur={() => setCursor(null)}
        onClick={(e) => {
          const i = (e.target as Element).getAttribute("data-i");
          onSelect(i === null || !data ? null : data.shapes[Number(i)].l);
        }}
      >
        {data && <Districts data={data} />}
        {cur && cur !== sel && <path className="cursor" d={cur.d} />}
        {hov && hov !== sel && <path className="lift-halo" d={hov.d} />}
        {hov && hov !== sel && <path className="lift" d={hov.d} />}
        {sel && <path className="lift-halo" d={sel.d} />}
        {sel && <path ref={selRef} className="lift sel" d={sel.d} />}
      </svg>
      <LogoLoader className="heat-loading" label="Drawing district outlines…" size="panel" pending={!data} />
      <div ref={tipRef} className="heat-tip" hidden={!shown} aria-hidden="true">
        {shown && (
          <>
            <strong>{shown.t[0]}</strong>
            <span>{shown.t[1]}</span>
            <span>Last: {shown.t[2]}</span>
            <span>Premium: {shown.t[3]} of cover</span>
          </>
        )}
      </div>
    </div>
  );
}
