import { eventRows } from "@/lib/server/views";
import { Timeline } from "@/components/Timeline";

export const revalidate = 15;

export default async function Events() {
  const [main, demo] = await Promise.all([eventRows("main"), eventRows("demo")]);
  return (
    <section className="wrap section">
      <div className="kicker">Event timeline</div>
      <h1 style={{ margin: "12px 0 24px" }}>Shutdowns on chain</h1>
      <h2 style={{ margin: "24px 0 12px" }}>Main pool</h2>
      <Timeline events={main} />
      <h2 style={{ margin: "36px 0 12px" }}>Demo pool</h2>
      <Timeline events={demo} />
    </section>
  );
}
