import Link from "next/link";
import { istDateTime } from "@siope/core/model/card/format";
import type { EventRow } from "@/lib/server/views";
import { Arcs } from "./Arcs";

export function Timeline({ events }: { events: EventRow[] }) {
  if (events.length === 0)
    return (
      <div className="empty">
        <Arcs off />
        <p>No events yet. Replay one from the <Link href="/demo">demo page</Link>.</p>
      </div>
    );
  return (
    <ul className="timeline">
      {events.map((e) => (
        <li key={e.address}>
          <Arcs off />
          <span className="when">{istDateTime(e.startTs)}</span>
          <span>
            <strong>{e.district}</strong>, {e.state} · {Math.round((e.endTs - e.startTs) / 3600)} h · {e.attestations === 3 ? "2 of 2" : "1 of 2"} attestors{" "}
            {e.replay && <span className="tag replay">REPLAY</span>}
          </span>
          <Link href={`/events/${e.address}`}>{e.confirmed ? "evidence" : "pending"}</Link>
        </li>
      ))}
    </ul>
  );
}
