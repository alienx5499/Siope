import { deployed } from "@/lib/server/deps";
import { poolStats } from "@/lib/server/views";
import { Liquidity } from "@/components/Liquidity";

export const revalidate = 15;

export default async function Pool() {
  const d = deployed();
  const s = await poolStats("main");
  return (
    <section className="wrap section grid2">
      <div>
        <div className="kicker">Liquidity</div>
        <h1 style={{ margin: "12px 0 16px" }}>The pool that pays</h1>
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
