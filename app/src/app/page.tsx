import Image from "next/image";
import Link from "next/link";
import { eventRows, poolStats } from "@/lib/server/views";
import { features } from "@/lib/server/deps";
import { Assistant } from "@/components/Assistant";
import { Timeline } from "@/components/Timeline";
import { Heatmap } from "@/components/Heatmap";
import { DATASET_SIZE, HEAT_ROWS } from "@/lib/server/dataset";
import { pct } from "@/lib/server/heatmap";
import { HomeHero } from "@/components/HomeHero";
import { HowItWorks } from "@/components/HowItWorks";
import { Notice } from "@/components/Notice";

export const revalidate = 15;

export default async function Home() {
  const [main, demo, mainEvents, demoEvents] = await Promise.all([poolStats("main"), poolStats("demo"), eventRows("main"), eventRows("demo")]);
  return (
    <>
      <HomeHero />
      <section className="wrap hero-lede">
        <p className="lede">
          India ordered 65 internet shutdowns in 2025. A delivery rider in a district under a shutdown order can&rsquo;t take orders that day. Siope is a mutual cover pool: a worker
          buys a day-rate cover for their district, two independent attestors confirm the published order from the public tracker, and the program pays every matching policy. Nobody
          files a claim.
        </p>
      </section>

      <section className="section">
        <div className="wrap split">
          <figure className="plate">
            <div className="notice-host">
              <Image src="/art/problem.webp" alt="An empty market lane at dusk: dark shopfronts, a shutdown order pinned to a board, the signal tower far away" width={2400} height={1351} sizes="(max-width: 860px) 100vw, 560px" />
              <Notice box={{ left: 10, top: 46.3, width: 9.4, height: 23.7, rotate: 0.4 }} />
            </div>
            <figcaption>Voice calls still work. Mobile data does not.</figcaption>
          </figure>
          <div>
            <h2 className="sec">One order, and the app that pays the day goes quiet</h2>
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
          <h2 className="sec">How a payout happens</h2>
          <HowItWorks />
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <div className="heat-intro">
            <h2 className="sec">Five years of shutdowns, district by district</h2>
            <p>
              I scraped all {DATASET_SIZE} records of the SFLC.in tracker with Firecrawl and matched each district to its LGD code. The darker a district, the more days a year it
              lost to shutdowns. That number sets its premium: a district that rarely goes dark pays the 2% floor, and the worst, {HEAT_ROWS[0]?.name}, pays{" "}
              {pct(HEAT_ROWS[0]?.premiumBps ?? 200)} of the cover.
            </p>
            <p className="note">Pick a district on the map or in the table to see its days lost, last shutdown and premium. The two stay in step.</p>
          </div>
          <Heatmap />
        </div>
      </section>

      <section className="section">
        <div className="wrap grid2">
          <div>
            <h2 className="sec">What backs the cover</h2>
            <p className="kicker">Pools on Solana devnet, in test USDC</p>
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
          <h2 className="sec">Shutdown events on chain</h2>
          <div className="pool-events">
            <h3>Main pool</h3>
            {mainEvents.length === 0 ? (
              <p className="note">No events in the main pool yet. Each one appears here once the attestors sign a published shutdown order.</p>
            ) : (
              <>
                <Timeline events={mainEvents.slice(0, 8)} />
                {mainEvents.length < 3 && <p className="note">New pool: confirmed events appear here as attestors sign them.</p>}
              </>
            )}
          </div>
          <div className="pool-events">
            <h3>Demo pool <span className="tag replay">REPLAY</span></h3>
            <p className="kicker">Past shutdowns run again from the demo page. Only this pool accepts replays.</p>
            <Timeline events={demoEvents.slice(0, 8)} />
            {demoEvents.length > 0 && demoEvents.length < 3 && <p className="note">New pool: replayed events appear here as attestors sign them.</p>}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap">
          <h2 className="sec">How it is built: one town, one job per building</h2>
          <Image className="figure-img" src="/art/architecture.webp" alt="Siope's parts drawn as a town: the Solana program as the stepwell, Firecrawl, two attestors, the SFLC.in tracker, ElevenLabs, Supabase, Pollar, the Next.js app and Vercel, joined by labelled arrows" width={2400} height={1501} sizes="(max-width: 1120px) 100vw, 1072px" />
        </div>
      </section>
    </>
  );
}
