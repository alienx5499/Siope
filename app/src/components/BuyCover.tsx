"use client";
// Buy cover by district. The program mints a soulbound policy NFT to the buyer in the same transaction.
// A Pollar wallet pays the premium in a plain tUSDC transfer and Siope's issuer buys the policy for it.
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Address } from "@solana/kit";
import { buyIx, newNonce } from "@siope/adapters/solana/actions";
import { fieldValue, quote, type PoolTerms } from "@siope/core/model/cover";
import { DISTRICTS } from "@siope/core/model/districts";
import { districtTerms } from "@siope/core/model/risk";
import { formatTusdc, toMicro } from "@siope/core/model/money";
import { istDate } from "@siope/core/model/card/format";
import { confirmSignature, sendWithWallet } from "@/lib/client/tx";
import { usePollarWorker } from "@/lib/client/pollar";
import { buyWithPollar } from "@/lib/client/pollar-cover";
import { useSigner } from "@/lib/client/wallet";
import { TxStatus } from "./TxStatus";
import { useTx } from "./useTx";

/** `risk`: shutdown-days per year by LGD district; it prices each district. */
type Props = { pool: string; mint: string; terms: PoolTerms; risk: Readonly<Record<number, number>>; defaultDistrict?: number };

export function BuyCover({ pool, mint, terms: poolTerms, risk, defaultDistrict = 208 }: Props) {
  const signer = useSigner();
  const worker = usePollarWorker();
  const viaPollar = !signer && Boolean(worker.wallet);
  const { state, run } = useTx();
  const router = useRouter();
  const [district, setDistrict] = useState(defaultDistrict);
  const [days, setDays] = useState(7);
  const [daily, setDaily] = useState(500);
  const [policy, setPolicy] = useState<string | null>(null);
  const d = DISTRICTS.find((x) => x.lgd === district)!;
  const terms = useMemo(() => districtTerms(poolTerms, risk, district), [poolTerms, risk, district]);
  const [now] = useState(() => Math.floor(Date.now() / 1000));
  const q = useMemo(() => quote(terms, toMicro(daily), days, now), [terms, daily, days, now]);

  /** Confirmed on chain: open the policy page at once (its card image loads there). */
  function issued(policy: string, progress: (m: string) => void) {
    setPolicy(policy);
    progress("Issued. Opening your policy card…");
    router.push(`/policy/${policy}`);
  }

  async function buy(progress: (m: string) => void) {
    if (viaPollar) {
      const r = await buyWithPollar(worker.pay, { pool, districtCode: d.lgd, days, daily }, progress);
      issued(r.policy, progress);
      return r.signature;
    }
    const ref = { pool: pool as Address, mint: mint as Address };
    const { instruction, policy } = await buyIx(signer!, ref, { districtCode: d.lgd, stateCode: d.stateLgd, days, dailyCover: toMicro(daily) }, newNonce());
    progress("Your wallet is asking you to sign the purchase…");
    const sig = await sendWithWallet(signer!, [instruction]);
    progress("Sent. Devnet is confirming it, usually within two seconds…");
    await confirmSignature(sig);
    issued(policy, progress);
    return sig;
  }

  return (
    <div className="panel">
      <h3>Cover for your district</h3>
      <label htmlFor="district">District (LGD code)</label>
      <select id="district" value={district} onChange={(e) => setDistrict(Number(e.target.value))}>
        {DISTRICTS.map((x) => (
          <option key={x.lgd} value={x.lgd}>
            {x.name}, {x.state} ({x.lgd})
          </option>
        ))}
      </select>
      <div className="row">
        <div>
          <label htmlFor="days">Days of cover</label>
          <input id="days" type="number" min={1} max={365} value={days || ""} onChange={(e) => setDays(fieldValue(e.target.value, 365))} />
        </div>
        <div>
          <label htmlFor="daily">Day rate (tUSDC)</label>
          <input id="daily" type="number" min={1} value={daily || ""} onChange={(e) => setDaily(fieldValue(e.target.value))} />
        </div>
      </div>
      <dl>
        <div className="stat"><dt>Premium ({terms.premiumBps / 100}% of cover)</dt><dd>{formatTusdc(q.premium)} tUSDC</dd></div>
        <div className="stat"><dt>Most it can pay</dt><dd>{formatTusdc(q.maxPayout)} tUSDC</dd></div>
        <div className="stat"><dt>Cover window</dt><dd>{istDate(q.startsAt)} to {istDate(q.endsAt)}</dd></div>
      </dl>
      <p className="note">
        {terms.waitingSecs > 0
          ? `Cover starts ${terms.waitingSecs / 3600} hours after you buy, so nobody can buy after a shutdown begins.`
          : "Demo pool: no waiting period, so a replayed event can pay right away."}{" "}
        Up to {terms.maxDaysPerEvent} paid days per shutdown. The rate comes from this district&rsquo;s shutdown days over the last five years ({(risk[district] ?? 0).toFixed(1)} a
        year; data: SFLC.in, CC BY-NC-SA 4.0).
      </p>
      <button className="btn" disabled={(!signer && !viaPollar) || state.busy || !days || !daily} onClick={() => run("Buying cover", buy)}>
        {signer ? "Buy cover" : viaPollar ? "Pay the premium with Pollar" : "Sign in first"}
      </button>
      {viaPollar && <p className="note">Pollar shows the tUSDC payment and waits for your yes. Pollar covers the network fee; Siope then issues the policy to your Pollar wallet.</p>}
      <TxStatus state={state} />
      {policy && (
        <p className="status">
          Your policy NFT is in your wallet. <Link href={`/policy/${policy}`}>See the policy card</Link>
        </p>
      )}
    </div>
  );
}
