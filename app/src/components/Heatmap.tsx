// District heatmap of shutdown-days per year (last five years): the map and the district table side by
// side, one selection shared between them. Rows and legend render with the page; outlines load after it.
import { istDate } from "@siope/core/model/card/format";
import { HEAT_ROWS } from "@/lib/server/dataset";
import { pct, STEP_LABELS } from "@/lib/server/heatmap";
import { HeatmapPanel } from "./HeatmapPanel";
import type { DistrictRow } from "./HeatmapTable";

export function Heatmap() {
  const rows: DistrictRow[] = HEAT_ROWS.map((r) => ({
    lgd: r.lgd,
    name: r.name,
    state: r.state,
    days: r.daysPerYear,
    last: istDate(r.lastStart),
    premium: pct(r.premiumBps),
  }));
  return (
    <div className="heatmap">
      <HeatmapPanel
        rows={rows}
        label={`Map of India by district: ${HEAT_ROWS.length} districts had an internet shutdown in the last five years. The table beside it lists them.`}
      />
      <figure className="legend">
        <figcaption>Days a year without mobile internet</figcaption>
        <ol>
          <li><span className="h0" /> No shutdown</li>
          {STEP_LABELS.map((l, i) => (
            <li key={l}><span className={`h${i + 1}`} /> {l}</li>
          ))}
        </ol>
      </figure>
      <p className="note credit">
        Data: <a href="https://internetshutdowns.in/">SFLC.in</a> (<a href="https://creativecommons.org/licenses/by-nc-sa/4.0/">CC BY-NC-SA 4.0</a>) · Boundaries: <a href="https://github.com/ramSeraph/indian_admin_boundaries">LGD via Datameet</a> (<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0</a>)
      </p>
    </div>
  );
}
