// Rebuilds data/geo/districts.topo.json, the heatmap's district outlines.
// Source: LGD_Districts from github.com/ramSeraph/indian_admin_boundaries (release "districts"),
// LGD/Bharatmaps boundaries mapped to LGD codes, CC0 1.0 (credit the Datameet community).
//   bun run scripts/geo.ts path/to/LGD_Districts.geojsonl
// Keeps the district and state LGD codes, simplifies to 1.2% of the vertices (shapes kept) and quantises; about 320 KB.
import { $ } from "bun";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

const src = process.argv[2];
if (!src) throw new Error("usage: bun run scripts/geo.ts LGD_Districts.geojsonl");
const features = (await Bun.file(src).text())
  .trim()
  .split("\n")
  .map((line) => {
    const f = JSON.parse(line);
    return { type: "Feature", geometry: f.geometry, properties: { lgd: Number(f.properties.dist_lgd), st: Number(f.properties.state_lgd) } };
  });
const tmp = join(await mkdtemp(join(tmpdir(), "siope-geo-")), "districts.geojson");
await Bun.write(tmp, JSON.stringify({ type: "FeatureCollection", features }));
const out = new URL("../data/geo/districts.topo.json", import.meta.url).pathname;
await $`bunx mapshaper@0.8.14 ${tmp} -simplify 1.2% weighted keep-shapes -clean -o format=topojson quantization=20000 ${out}`;
console.log(`wrote ${features.length} districts to ${out}`);
