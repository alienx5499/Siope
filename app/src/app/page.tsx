import Image from "next/image";
import Link from "next/link";
import { eventRows, poolStats } from "@/lib/server/views";
import { features } from "@/lib/server/deps";
import { Assistant } from "@/components/Assistant";
import { Timeline } from "@/components/Timeline";
import { Heatmap } from "@/components/Heatmap";
import { DATASET_SIZE, HEAT_ROWS } from "@/lib/server/dataset";
import { pct } from "@/lib/server/heatmap";

export const revalidate = 15;

export default async function Home() {
  const [main, demo, events] = await Promise.all([poolStats("main"), poolStats("demo"), eventRows("demo")]);
  return (
    <>
      <section className="hero-art">
        <Image className="art light" src="/art/hero-plate-light.webp" alt="A small Indian district town at dusk: a stone stepwell, flat roofs and one tall signal tower" fill priority sizes="100vw" />
        <Image className="art dark" src="/art/hero-plate-dark.webp" alt="" fill priority sizes="100vw" />
        <div className="wrap hero-copy">
          <div className="kicker">Devnet prototype · India · Solana</div>
          <h1>When the internet is switched off, the day&rsquo;s pay should still arrive.</h1>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <Link className="btn seal" href="/demo">Try the demo</Link>
            <Link className="btn ghost" href="/events">See confirmed events</Link>
          </div>
        </div>
      </section>
      <section className="wrap hero-lede">
        <p className="lede">
          India ordered 65 internet shutdowns in 2025. A delivery rider in a district under a shutdown order can&rsquo;t take orders that day. Siope is a mutual cover pool: a worker
          buys a day-rate cover for their district, two independent attestors confirm the published order from the public tracker, and the program pays every matching policy. Nobody
          files a claim.
        </p>
      </section>

      <section className="section">
        <div className="wrap grid2">
          <Image className="figure-img" src="/art/problem.webp" alt="An empty market lane at dusk: dark shopfronts, a blank notice pinned to a board, the signal tower far away" width={2400} height={1351} sizes="(max-width: 860px) 100vw, 560px" />
          <div>
            <div className="kicker">Why</div>
            <h2 style={{ margin: "10px 0 20px" }}>One order, and the app that pays the day goes quiet</h2>
            <p>
              India had 65 internet shutdowns in 2025, the most of any democracy (<a href="https://www.accessnow.org/internet-shutdowns-2025/">Access Now, KeepItOn</a>). A shutdown order cuts a delivery rider or cab driver off from the app that
              pays them. Voice calls still work, mobile data does not.
            </p>
            <p className="note">
              Automatic payouts on a public trigger already work for Indian informal workers: SEWA&rsquo;s heat cover paid more than 46,000 women after the May 2024 heatwaves (<a href="https://www.npr.org/sections/goats-and-soda/2025/07/16/g-s1-76948/hot-temperatures-insurance-gig-workers-india">NPR</a>). I
              could not find any cover that pays for lost connectivity.
            </p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="kicker">How it works</div>
          <Image className="figure-img wide" src="/art/how-it-works.webp" alt="Six steps: buy cover, an order is published, Firecrawl reads it, two attestors sign the same hash, the program pays, a Hindi voice note reaches the phone" width={2400} height={637} sizes="(max-width: 1120px) 100vw, 1072px" />
        </div>
      </section>

      <section className="section">
        <div className="wrap grid3">
          <div className="step">
            <div className="n">01</div>
            <h3>Buy cover by district</h3>
            <p>Pick your district by its LGD code, a day rate and a term. You get a soulbound policy NFT that cannot be sold or moved.</p>
          </div>
          <div className="step">
            <div className="n">02</div>
            <h3>Attestors read the order</h3>
            <p>Each attestor scrapes the SFLC.in tracker with Firecrawl, hashes the page, and signs. The event counts only when both sign the same evidence.</p>
          </div>
          <div className="step">
            <div className="n">03</div>
            <h3>Pay is sent, a voice note follows</h3>
            <p>Any crank pays each overlapping policy its day rate for the days lost, once. Voice calls work during data shutdowns, so the worker gets a Hindi voice note.</p>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap grid2">
          <div>
            <div className="kicker">Where the internet goes dark</div>
            <h2 style={{ margin: "10px 0 20px" }}>Five years of shutdowns, district by district</h2>
            <p>
              I scraped all {DATASET_SIZE} records of the SFLC.in tracker with Firecrawl and matched each district to its LGD code. The darker a district, the more days a year it
              lost to shutdowns. That number sets its premium: a district that rarely goes dark pays the 2% floor, and the worst, {HEAT_ROWS[0]?.name}, pays{" "}
              {pct(HEAT_ROWS[0]?.premiumBps ?? 200)} of the cover.
            </p>
            <p className="note">Hover a district for its count, last shutdown and premium. The table under the map has the same numbers.</p>
          </div>
          <Heatmap />
        </div>
      </section>

      <section className="section">
        <div className="wrap grid2">
          <div>
            <div className="kicker">Pools on devnet</div>
            <h2 style={{ margin: "10px 0 20px" }}>What backs the cover</h2>
            <dl>
              <div className="stat"><dt>Main pool liquidity</dt><dd>{main.liquidity} tUSDC</dd></div>
              <div className="stat"><dt>Main pool open cover</dt><dd>{main.exposure} tUSDC</dd></div>
              <div className="stat"><dt>Main pool waiting period</dt><dd>{main.waitingHours} h</dd></div>
              <div className="stat"><dt>Demo pool liquidity</dt><dd>{demo.liquidity} tUSDC</dd></div>
              <div className="stat"><dt>Policies sold (main + demo)</dt><dd>{main.policies + demo.policies}</dd></div>
            </dl>
            <p className="note">This is a prototype of the trigger and payout layer a licensed insurer could run. In India only IRDAI-licensed insurers can sell cover.</p>
          </div>
          <Assistant enabled={features.elevenlabs && Boolean(features.agentId)} />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="kicker">Latest events, demo pool</div>
          <h2 style={{ margin: "10px 0 20px" }}>Confirmed by two attestors</h2>
          <Timeline events={events.slice(0, 8)} />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="kicker">How it is built</div>
          <h2 style={{ margin: "10px 0 20px" }}>One town, one job per building</h2>
          <Image className="figure-img wide" src="/art/architecture.webp" alt="Siope's parts drawn as a town: the Solana program as the stepwell, Firecrawl, two attestors, the SFLC.in tracker, ElevenLabs, Supabase, Pollar, the Next.js app and Vercel, joined by labelled arrows" width={2400} height={1501} sizes="(max-width: 1120px) 100vw, 1072px" />
        </div>
      </section>
    </>
  );
}
