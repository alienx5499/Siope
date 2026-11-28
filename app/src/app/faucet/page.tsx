import { deployed } from "@/lib/server/deps";
import { Faucet } from "@/components/Faucet";

export default function FaucetPage() {
  const d = deployed();
  return (
    <section className="wrap section grid2">
      <div>
        <div className="kicker">Test token</div>
        <h1 style={{ margin: "12px 0 16px" }}>Siope test USDC</h1>
        <p className="lede">tUSDC is a devnet SPL token made for this prototype: 6 decimals, a fixed supply of 1.51 billion, and no mint authority left. It has no value.</p>
        <p className="mono">{d.mint}</p>
      </div>
      <Faucet mint={d.mint} />
    </section>
  );
}
