// District outlines for the heatmap, projected once on the server; the browser gets plain SVG paths.
// Boundaries: LGD/Bharatmaps district layer via github.com/ramSeraph/indian_admin_boundaries
// (CC0 1.0; collated by the Datameet community), simplified with mapshaper (scripts/geo.ts).
import "server-only";
import { geoMercator, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import type { FeatureCollection, Geometry } from "geojson";
import type { Topology } from "topojson-specification";
import topo from "../../../../data/geo/districts.topo.json";

export const MAP_W = 600;
export const MAP_H = 680;

export type DistrictShape = { lgd: number; d: string };

let shapes: DistrictShape[] | null = null;

export function districtShapes(): DistrictShape[] {
  if (shapes) return shapes;
  const t = topo as unknown as Topology;
  const fc = feature(t, t.objects[Object.keys(t.objects)[0]]) as FeatureCollection<Geometry, { lgd: number }>;
  // whole-pixel precision: a 600 px map needs no more, and it halves the payload
  const path = geoPath(geoMercator().fitSize([MAP_W, MAP_H], fc)).digits(0);
  shapes = fc.features.flatMap((f) => {
    const d = path(f);
    return d ? [{ lgd: f.properties.lgd, d }] : [];
  });
  return shapes;
}
