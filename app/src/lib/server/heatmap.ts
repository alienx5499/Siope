// Heatmap view-model: each district outline with its colour step and hover text. Built once per server.
import "server-only";
import { istDate } from "@siope/core/model/card/format";
import { districtByCode } from "@siope/core/model/districts";
import { PRICING } from "@siope/core/model/risk";
import { HEAT_ROWS, type HeatRow } from "./dataset";
import { districtShapes, MAP_H, MAP_W } from "./map";

/** Upper bounds of the five colour steps, in shutdown-days per year. */
export const STEPS = [0.5, 2, 5, 15, Infinity];
export const STEP_LABELS = ["under 0.5", "0.5 to 2", "2 to 5", "5 to 15", "15 or more"];
const step = (daysPerYear: number) => STEPS.findIndex((s) => daysPerYear < s) + 1;
export const pct = (bps: number) => `${(bps / 100).toFixed(bps % 100 ? 2 : 0)}%`;

/** One map district: outline, colour step 0 to 5, and tooltip lines (name, history, last, premium). */
export type HeatShape = { d: string; s: number; t: [string, string, string, string] };
export type HeatmapData = { w: number; h: number; shapes: HeatShape[] };

function tip(lgd: number, r: HeatRow | undefined): HeatShape["t"] {
  const d = districtByCode(lgd);
  const name = d ? `${d.name}, ${d.state}` : `District ${lgd}`;
  if (!r) return [name, "No shutdown in the last 5 years", "none", pct(PRICING.floorBps)];
  return [name, `${r.shutdowns} shutdown${r.shutdowns === 1 ? "" : "s"}, ${r.daysPerYear.toFixed(1)} days a year`, istDate(r.lastStart), pct(r.premiumBps)];
}

let data: HeatmapData | null = null;

export function heatmapData(): HeatmapData {
  if (data) return data;
  const byLgd = new Map(HEAT_ROWS.map((r) => [r.lgd, r]));
  const shapes = districtShapes().map(({ lgd, d }) => {
    const r = byLgd.get(lgd);
    return { d, s: r ? step(r.daysPerYear) : 0, t: tip(lgd, r) };
  });
  data = { w: MAP_W, h: MAP_H, shapes };
  return data;
}
