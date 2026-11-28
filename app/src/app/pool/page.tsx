import Image from "next/image";
import { deployed } from "@/lib/server/deps";
import { poolStats } from "@/lib/server/views";
import { Liquidity } from "@/components/Liquidity";

export const revalidate = 15;

export default async function Pool() {
  const d = deployed();
  const s = await poolStats("main");
  return (
    <section className="wrap section grid2">
      <div className="page-head">
        <figure className="plate">
          <Image src="/art/pool.webp" alt="A deep stone stepwell at dusk with a closed sluice gate and a channel leading to the town" width={1600} height={900} sizes="(max-width: 860px) 100vw, 560px" priority />
        </figure>
        <div className="kicker" style={{ marginTop: 32 }}>Liquidity</div>
        <h1>The pool that pays</h1>
        <dl>
          <div className="stat"><dt>Liquidity</dt><dd>{s.liquidity} tUSDC</dd></div>
          <div className="stat"><dt>Open cover (exposure)</dt><dd>{s.exposure} tUSDC</dd></div>
          <div className="stat"><dt>Policies</dt><dd>{s.policies}</dd></div>
        </dl>
        <p className="note">New cover is refused once open cover would pass 80% of liquidity. LPs can withdraw only the part not backing open cover.</p>
      </div>
      <Liquidity pool={d.pools.main} mint={d.mint} />
    </section>
  );
}
