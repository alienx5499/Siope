"use client";
// First sign-in option for workers: Google or email through Pollar, no wallet app needed.
import { shortId } from "@siope/core/model/card/format";
import { usePollarWorker } from "@/lib/client/pollar";
import { useAccount } from "@/lib/client/wallet";

export function PollarSignIn() {
  const w = usePollarWorker();
  const { account, restoring } = useAccount();
  // One sign-in at a time: a connected wallet app hides the Pollar option.
  if (!w.enabled || account || restoring) return null;
  if (w.wallet)
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span className="mono" title={`Pollar wallet ${w.wallet}`}>Pollar · {shortId(w.wallet)}</span>
        <button className="btn ghost" onClick={w.signOut}>Sign out</button>
      </div>
    );
  return (
    <>
      <button className="btn" onClick={w.signIn}>Sign in with Google (Pollar)</button>
      {w.error && <span className="status err" role="alert"> {w.error}</span>}
    </>
  );
}
