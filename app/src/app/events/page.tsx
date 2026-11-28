import { eventRows } from "@/lib/server/views";
import { Timeline } from "@/components/Timeline";

export const revalidate = 15;

export default async function Events() {
  const [main, demo] = await Promise.all([eventRows("main"), eventRows("demo")]);
  return (
    <section className="wrap section">
      <div className="page-head">
        <div className="kicker">Event timeline</div>
        <h1>Shutdowns on chain</h1>
        <p className="lede">Each row is a shutdown both attestors signed. Open one for its evidence and check the hash yourself.</p>
      </div>
      <h2 style={{ margin: "40px 0 12px" }}>Main pool</h2>
      <Timeline events={main} />
      <h2 style={{ margin: "48px 0 12px" }}>Demo pool</h2>
      <Timeline events={demo} />
    </section>
  );
}
