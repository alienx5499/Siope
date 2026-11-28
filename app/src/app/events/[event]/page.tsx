import { notFound } from "next/navigation";
import { istDateTime } from "@siope/core/model/card/format";
import { trackerUrl } from "@siope/adapters/tracker";
import { findEvent, trackerForHash } from "@/lib/server/views";
import { shutdownRow, SFLC_CREDIT } from "@/lib/server/dataset";
import { EvidenceCheck } from "@/components/EvidenceCheck";
import { archivedEvidence } from "@/lib/server/evidence";

export default async function EventPage({ params }: { params: Promise<{ event: string }> }) {
  const { event } = await params;
  const e = await findEvent(event);
  if (!e) notFound();
  const known = await trackerForHash(e.evidenceHash);
  const archived = known ? null : await archivedEvidence(e.evidenceHash);
  const trackerId = known ?? archived?.trackerId;
  const row = trackerId ? shutdownRow(trackerId) : undefined;
  const order = row?.order;
  return (
    <section className="wrap section grid2">
      <div className="page-head">
        <div className="kicker">Event {e.replay && <span className="tag replay">REPLAY</span>}</div>
        <h1>
          {e.district}, {e.state}
        </h1>
        <dl>
          <div className="stat"><dt>Window</dt><dd>{istDateTime(e.startTs)} to {istDateTime(e.endTs)}</dd></div>
          <div className="stat"><dt>Attestors</dt><dd>{e.attestations === 3 ? "2 of 2 signed" : "1 of 2 signed"}</dd></div>
          <div className="stat"><dt>Status</dt><dd>{e.confirmed ? "confirmed" : "waiting for second attestor"}</dd></div>
        </dl>
        <p className="note">Evidence hash on chain</p>
        <p className="mono">{e.evidenceHash}</p>
        {row && (
          <>
            <p className="note">Tracker page hash (sha256 of the Firecrawl markdown in the dataset)</p>
            <p className="mono">{row.pageSha256}</p>
          </>
        )}
        {order && (
          <>
            <p className="note">
              Government order PDF hash (sha256 of the PDF bytes) · <a href={order.pdfUrl}>order PDF</a>
            </p>
            <p className="mono">{order.pdfSha256}</p>
            <dl>
              {order.orderNumber && <div className="stat"><dt>Order number</dt><dd>{order.orderNumber}</dd></div>}
              {order.authority && <div className="stat"><dt>Issued by</dt><dd>{order.authority}</dd></div>}
              {order.orderDate && <div className="stat"><dt>Order date</dt><dd>{order.orderDate}</dd></div>}
              {order.statedStart && <div className="stat"><dt>Window stated in the order</dt><dd>{order.statedStart} to {order.statedEnd ?? "not stated"}</dd></div>}
            </dl>
            <p className="note">Order fields read from the PDF with Firecrawl; check them against the PDF itself.</p>
          </>
        )}
        {e.replay && <p className="note">A replay keeps the real record&rsquo;s duration and evidence and moves the window to the time of the replay.</p>}
        {trackerId && (
          <p>
            Source: <a href={row?.url ?? trackerUrl(trackerId)}>SFLC.in tracker record {trackerId}</a> ({SFLC_CREDIT})
          </p>
        )}
        <p>
          <a href={`https://explorer.solana.com/address/${e.address}?cluster=devnet`}>Event account on Solana Explorer</a>
        </p>
      </div>
      {known ? (
        <EvidenceCheck src={`/api/evidence/${known}`} onChain={e.evidenceHash} />
      ) : archived ? (
        <EvidenceCheck src={archived.url} onChain={e.evidenceHash} live />
      ) : (
        <p className="note">This event was attested from a live Firecrawl snapshot that was not archived.</p>
      )}
    </section>
  );
}
