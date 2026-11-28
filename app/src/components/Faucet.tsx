"use client";
import { useEffect, useState } from "react";
import type { Address } from "@solana/kit";
import { faucetIx } from "@siope/adapters/solana/actions";
import { formatTusdc } from "@siope/core/model/money";
import { sendWithWallet, tusdcBalance } from "@/lib/client/tx";
import { useAccount, useSigner } from "@/lib/client/wallet";
import { usePollarWorker } from "@/lib/client/pollar";
import { pollarFaucet } from "@/lib/client/pollar-cover";
import { TxStatus } from "./TxStatus";
import { useTx } from "./useTx";

export function Faucet({ mint }: { mint: string }) {
  const { account } = useAccount();
  const signer = useSigner();
  const worker = usePollarWorker();
  const owner = account?.address ?? worker.wallet;
  const viaPollar = !signer && Boolean(worker.wallet);
  const { state, run } = useTx();
  const [balance, setBalance] = useState<bigint | null>(null);

  useEffect(() => {
    if (owner) tusdcBalance(owner, mint).then(setBalance, () => setBalance(null));
  }, [owner, mint, state.signature]);

  return (
    <div className="panel">
      <h3>10,000 test USDC</h3>
      <p className="note">Once per wallet every 24 hours, enforced by the program (for a Pollar wallet, by Siope&rsquo;s server, which sends and pays for it). tUSDC is a devnet test token with no value.</p>
      <button
        className="btn"
        disabled={(!signer && !viaPollar) || state.busy}
        onClick={() => run("Faucet", async () => (viaPollar ? pollarFaucet() : sendWithWallet(signer!, [await faucetIx(signer!, mint as Address)])))}
      >
        {signer || viaPollar ? "Get 10,000 tUSDC" : "Sign in first"}
      </button>
      <TxStatus state={state} />
      {balance !== null && <p className="figure">{formatTusdc(balance)} tUSDC</p>}
      <p className="note">
        Need devnet SOL for fees? Use the <a href="https://faucet.solana.com/" target="_blank" rel="noreferrer">official Solana devnet faucet</a>.
      </p>
    </div>
  );
}
