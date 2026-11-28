import Image from "next/image";
import { deployed } from "@/lib/server/deps";
import { Faucet } from "@/components/Faucet";

export default function FaucetPage() {
  const d = deployed();
  return (
    <section className="wrap section grid2">
      <div className="page-head">
        <figure className="plate">
          <Image src="/art/faucet.webp" alt="A stone public tap with a brass spout and a seal-red dot on its plinth, at the corner of a quiet lane at dusk" width={1600} height={1067} sizes="(max-width: 860px) 100vw, 560px" priority />
        </figure>
        <Image className="coin" src="/token/tusdc.png" alt="" width={96} height={96} style={{ marginTop: 32 }} />
        <div className="kicker">Test token</div>
        <h1>Siope test USDC</h1>
        <p className="lede">tUSDC is a devnet SPL token made for this prototype: 6 decimals, a fixed supply of 1.51 billion, and no mint authority left. It has no value.</p>
        <p className="mono">{d.mint}</p>
      </div>
      <Faucet mint={d.mint} />
    </section>
  );
}
