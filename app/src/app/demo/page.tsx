import { deployed } from "@/lib/server/deps";
import { poolTerms, replayOptions } from "@/lib/server/views";
import { BuyCover } from "@/components/BuyCover";
import { RISK_DAYS } from "@/lib/server/dataset";
import { Faucet } from "@/components/Faucet";
import { DemoReplay } from "@/components/DemoReplay";

export const revalidate = 60;

export default async function Demo() {
  const d = deployed();
  const terms = await poolTerms("demo");
  return (
    <section className="wrap section">
      <div className="kicker">Demo pool · no waiting period</div>
      <h1 style={{ margin: "12px 0 16px" }}>Watch a payout happen</h1>
      <p className="lede">
        Three steps with any devnet wallet. The shutdown you replay is a real past event from the SFLC.in tracker, run again from now. It is marked REPLAY on chain and only this demo
        pool accepts replays.
      </p>
      <div className="grid3" style={{ marginTop: 32 }}>
        <div>
          <div className="kicker">Step 1</div>
          <Faucet mint={d.mint} />
        </div>
        <div>
          <div className="kicker">Step 2 · pick Kapurthala to match the default replay</div>
          <BuyCover pool={d.pools.demo} mint={d.mint} terms={terms} risk={RISK_DAYS} defaultDistrict={35} />
        </div>
        <div>
          <div className="kicker">Step 3</div>
          <DemoReplay options={replayOptions()} />
        </div>
      </div>
    </section>
  );
}
