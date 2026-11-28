// District outlines for the heatmap, projected once on the server; the browser gets plain SVG paths.
// Boundaries: LGD/Bharatmaps district layer via github.com/ramSeraph/indian_admin_boundaries
// (CC0 1.0; collated by the Datameet community), simplified with mapshaper (scripts/geo.ts).
import "server-only";
import { geoConicConformal, geoPath } from "d3-geo";
import { feature, mesh } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import type { GeometryCollection, Topology } from "topojson-specification";
import topo from "../../../../data/geo/districts.topo.json";

export const MAP_W = 600;
const PAD = 10;

type Props = { lgd: number; st: number };
export type DistrictShape = { lgd: number; d: string };
export type IndiaMap = { w: number; h: number; districts: DistrictShape[]; states: string; nation: string };

let map: IndiaMap | null = null;

export function indiaMap(): IndiaMap {
  if (map) return map;
  const t = topo as unknown as Topology<{ districts: GeometryCollection<Props> }>;
  const obj = t.objects[Object.keys(t.objects)[0] as "districts"];
  const fc = feature(t, obj) as FeatureCollection<Geometry, Props>;
  // Lambert conformal conic, the usual projection for maps of India: north up, shapes true to the eye.
  const proj = geoConicConformal().parallels([12, 28]).rotate([-80, 0]).fitWidth(MAP_W - 2 * PAD, fc);
  const [[, y0], [, y1]] = geoPath(proj).bounds(fc);
  const h = Math.ceil(y1 - y0) + 2 * PAD;
  proj.fitExtent([[PAD, PAD], [MAP_W - PAD, h - PAD]], fc);
  // one decimal keeps coasts smooth when the map is drawn larger than 600 px
  const abs = geoPath(proj).digits(1);
  const path = (o: Parameters<typeof abs>[0]) => relative(abs(o));
  const districts = fc.features.flatMap((f) => {
    const d = path(f);
    return d ? [{ lgd: f.properties.lgd, d }] : [];
  });
  const states = path(mesh(t, obj, (a, b) => a !== b && (a.properties as Props).st !== (b.properties as Props).st));
  const nation = path(mesh(t, obj, (a, b) => a === b));
  map = { w: MAP_W, h, districts, states, nation };
  return map;
}

const num = (v: number) => String(Math.round(v * 10) / 10).replace(/^(-?)0\./, "$1.");
const pair = (x: number, y: number) => `${num(x)}${y < 0 ? "" : ","}${num(y)}`;

/** Rewrites an absolute "M x,y L x,y … Z" path (d3 output) with relative steps: same shape, under half the bytes. */
export function relative(d: string | null): string {
  if (!d) return "";
  let out = "";
  let x = 0;
  let y = 0;
  let open = false; // inside an "l" run, where later pairs need no letter
  for (const [, cmd, args] of d.matchAll(/([MLZ])([^MLZ]*)/g)) {
    if (cmd === "Z") {
      out += "z";
      open = false;
      continue;
    }
    const [nx, ny] = args.split(",").map(Number);
    const dx = Math.round((nx - x) * 10) / 10;
    const dy = Math.round((ny - y) * 10) / 10;
    if (cmd === "M") [out, open] = [`${out}M${pair(nx, ny)}`, false];
    else if (!dx && !dy) continue;
    else [out, open] = [`${out}${open ? (dx < 0 ? "" : " ") : "l"}${pair(dx, dy)}`, true];
    [x, y] = [nx, ny];
  }
  return out;
}
