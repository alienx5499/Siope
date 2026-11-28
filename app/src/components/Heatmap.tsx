// District heatmap of shutdown-days per year (last five years): legend, credits and a table fallback
// render with the page; the outlines load after it (HeatmapMap).
import { istDate } from "@siope/core/model/card/format";
import { HEAT_ROWS, SFLC_CREDIT } from "@/lib/server/dataset";
import { pct, STEP_LABELS } from "@/lib/server/heatmap";
import { HeatmapMap } from "./HeatmapMap";

export function Heatmap() {
  return (
    <div className="heatmap">
      <HeatmapMap label={`Map of India by district: ${HEAT_ROWS.length} districts had an internet shutdown in the last five years. The table below lists them.`} />
      <ol className="legend" aria-label="Shutdown days per year">
        <li><span className="h0" /> none</li>
        {STEP_LABELS.map((l, i) => (
          <li key={l}><span className={`h${i + 1}`} /> {l}</li>
        ))}
      </ol>
      <details className="heat-table">
        <summary>All {HEAT_ROWS.length} districts as a table</summary>
        <table>
          <thead>
            <tr><th scope="col">District</th><th scope="col">Shutdowns (5 yr)</th><th scope="col">Days a year</th><th scope="col">Last shutdown</th><th scope="col">Premium</th></tr>
          </thead>
          <tbody>
            {HEAT_ROWS.map((r) => (
              <tr key={r.lgd}>
                <th scope="row">{r.name}, {r.state}</th><td>{r.shutdowns}</td><td>{r.daysPerYear.toFixed(1)}</td><td>{istDate(r.lastStart)}</td><td>{pct(r.premiumBps)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
      <p className="note">
        {SFLC_CREDIT}. District boundaries: LGD/Bharatmaps via ramSeraph/indian_admin_boundaries (CC0 1.0), collated by the Datameet community; simplified, indicative only.
      </p>
    </div>
  );
}
