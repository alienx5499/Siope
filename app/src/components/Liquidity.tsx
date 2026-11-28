"use client";
import { useState } from "react";
import type { Address } from "@solana/kit";
import { depositIx, withdrawIx } from "@siope/adapters/solana/actions";
import { toMicro } from "@siope/core/model/money";
import { fieldValue } from "@siope/core/model/cover";
import { sendWithWallet } from "@/lib/client/tx";
import { useSigner } from "@/lib/client/wallet";
import { TxStatus } from "./TxStatus";
import { useTx } from "./useTx";

export function Liquidity({ pool, mint }: { pool: string; mint: string }) {
  const signer = useSigner();
  const { state, run } = useTx();
  const [amount, setAmount] = useState(1000);
  const ref = { pool: pool as Address, mint: mint as Address };
  return (
    <div className="panel">
      <h3>Back the cover</h3>
      <p className="note">
        Deposits mint pool shares. Premiums raise what each share is worth; payouts lower it. Withdrawals are refused while open cover would be left unbacked.
      </p>
      <label htmlFor="amount">Amount (tUSDC, or shares to withdraw)</label>
      <input id="amount" type="number" min={1} value={amount || ""} onChange={(e) => setAmount(fieldValue(e.target.value))} />
      <p />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button className="btn" disabled={!signer || state.busy || !amount} onClick={() => run("Deposit", async () => sendWithWallet(signer!, [await depositIx(signer!, ref, toMicro(amount))]))}>
          Deposit
        </button>
        <button className="btn ghost" disabled={!signer || state.busy || !amount} onClick={() => run("Withdraw", async () => sendWithWallet(signer!, [await withdrawIx(signer!, ref, toMicro(amount))]))}>
          Withdraw shares
        </button>
      </div>
      <TxStatus state={state} />
    </div>
  );
}
