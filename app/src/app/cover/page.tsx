import Image from "next/image";
import { deployed } from "@/lib/server/deps";
import { poolTerms } from "@/lib/server/views";
import { BuyCover } from "@/components/BuyCover";
import { RISK_DAYS } from "@/lib/server/dataset";

export const revalidate = 60;

export default async function Cover() {
  const d = deployed();
  const terms = await poolTerms("main");
  return (
    <section className="wrap section grid2">
      <div className="page-head">
        <div className="kicker">Main pool</div>
        <h1>Cover your day rate</h1>
        <p className="lede">Choose the district where you work. If a published government order shuts down mobile internet there during your cover, you are paid for each day lost.</p>
        <p>
          The order has to appear in the public SFLC.in tracker and be confirmed by both attestors. Payouts are capped at {terms.maxDaysPerEvent} days per shutdown and at the days
          left on your cover. Cover starts {terms.waitingSecs / 3600} hours after you buy.
        </p>
        <p className="note">Devnet prototype. Paid in test USDC with no value. A real launch would sit behind an IRDAI-licensed insurer and pay in rupees.</p>
        <figure className="plate cover-art">
          <Image src="/art/policy-art.webp" alt="The policy card's artwork: a rider beside a parked scooter at dusk, the tower's arcs broken into dots, a red disc in the sky" width={800} height={800} sizes="(max-width: 860px) 80vw, 320px" />
          <figcaption>The art on every policy card</figcaption>
        </figure>
      </div>
      <BuyCover pool={d.pools.main} mint={d.mint} terms={terms} risk={RISK_DAYS} />
    </section>
  );
}
