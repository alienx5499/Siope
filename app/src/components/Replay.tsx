"use client";
// Simulate a shutdown: the server replays a real past tracker record through attest and claim.
import { useState } from "react";
import Link from "next/link";
import { formatTusdc } from "@siope/core/model/money";
import { explorerTx } from "@/lib/client/tx";
import { VoiceNote } from "./VoiceNote";

export type ReplayOption = { trackerId: string; label: string; districts: string; window: string; hours: number };
type Result = {
  via: string;
  events: { district: string; event: string; signatures: string[] }[];
  payouts: { policy: string; holder: string; amount: string; signature: string; voiceUrl: string }[];
};

export function Replay({ options, wallet }: { options: ReplayOption[]; wallet?: string }) {
  const [pick, setPick] = useState(options[0]?.trackerId ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<Result | null>(null);

  async function replay() {
    setBusy(true);
    setError("");
    setResult(null);
    const res = await fetch("/api/replay", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ trackerId: pick }) });
    const body = await res.json();
    setBusy(false);
    if (!res.ok) return setError(body.error ?? "replay failed");
    setResult(body);
  }

  const mine = result?.payouts.filter((p) => !wallet || p.holder === wallet) ?? [];
  return (
    <div className="panel">
      <h3>
        Simulate a shutdown <span className="tag replay">REPLAY</span>
      </h3>
      <p className="note">Picks a real past shutdown from the SFLC.in tracker and runs it again from now, through the same attest and claim path as a live event.</p>
      <label htmlFor="record">Tracker record</label>
      <select id="record" value={pick} onChange={(e) => setPick(e.target.value)}>
        {options.map((o) => (
          <option key={o.trackerId} value={o.trackerId}>
            {o.label}: {o.districts} · {o.window} ({o.hours} h)
          </option>
        ))}
      </select>
      <p />
      <button className="btn seal" disabled={busy} onClick={replay}>
        {busy ? "Attesting and paying…" : "Replay this shutdown"}
      </button>
      {error && <p className="status err" role="alert">{error}</p>}
      {result && (
        <div className="status" role="status">
          <p>Read from {result.via === "firecrawl" ? "the live tracker via Firecrawl" : "the saved tracker snapshot (no Firecrawl key yet)"}.</p>
          {result.events.map((e) => (
            <p key={e.event}>
              {e.district}: confirmed by 2 of 2 attestors ({e.signatures.map((s, i) => <a key={s} href={explorerTx(s)} target="_blank" rel="noreferrer">sig {i + 1} </a>)}) · <Link href={`/events/${e.event}`}>evidence</Link>
            </p>
          ))}
          <p>{result.payouts.length} {result.payouts.length === 1 ? "policy" : "policies"} paid with no claim filed.</p>
          {mine.map((p) => (
            <p key={p.signature} className="payout">
              {/* eslint-disable-next-line @next/next/no-img-element -- small sprite */}
              <img className="slip" src="/art/sprites/slip.webp" alt="" width={200} height={157} />
              <span>
              <strong>{formatTusdc(BigInt(p.amount))} tUSDC</strong> to your wallet · <a href={explorerTx(p.signature)} target="_blank" rel="noreferrer">payout tx</a> ·{" "}
              {p.voiceUrl.includes(".mp3") ? <VoiceNote src={p.voiceUrl} /> : <a href={p.voiceUrl}>voice note script (add ELEVENLABS_API_KEY for audio)</a>} ·{" "}
              <Link href={`/policy/${p.policy}`}>policy card</Link>
              </span>
            </p>
          ))}
        </div>
      )}
    </div>
  );
}
