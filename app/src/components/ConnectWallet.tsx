"use client";
// Lists Wallet Standard wallets that support Solana devnet (Phantom, Solflare, Backpack...).
import { useConnect, useDisconnect, useWallets, type UiWallet } from "@wallet-standard/react";
import { useState } from "react";
import { shortId } from "@siope/core/model/card/format";
import { CHAIN, useAccount } from "@/lib/client/wallet";
import { usePollarWorker } from "@/lib/client/pollar";

function WalletOption({ wallet, onDone }: { wallet: UiWallet; onDone: () => void }) {
  const { setAccount } = useAccount();
  const [busy, connect] = useConnect(wallet);
  return (
    <button
      className="btn ghost"
      disabled={busy}
      onClick={async () => {
        const accounts = await connect();
        if (accounts[0]) setAccount(accounts[0], wallet.name);
        onDone();
      }}
    >
      {wallet.name}
    </button>
  );
}

function Disconnect({ wallet }: { wallet: UiWallet }) {
  const { setAccount } = useAccount();
  const [, disconnect] = useDisconnect(wallet);
  return (
    <button className="btn ghost" onClick={async () => (await disconnect(), setAccount(null))}>
      Disconnect
    </button>
  );
}

export function ConnectWallet() {
  const wallets = useWallets().filter((w) => w.chains.includes(CHAIN));
  const { account, restoring } = useAccount();
  const [open, setOpen] = useState(false);
  const pollarWallet = usePollarWorker().wallet;
  if (pollarWallet && !account) return null; // signed in with Pollar: no second sign-in option
  if (restoring) return <span className="note">Reconnecting wallet…</span>;
  if (account) {
    const wallet = wallets.find((w) => w.accounts.some((a) => a.address === account.address));
    return (
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        <span className="mono" title={account.address}>{shortId(account.address)}</span>
        {wallet && <Disconnect wallet={wallet} />}
      </div>
    );
  }
  if (!open) return <button className="btn ghost" onClick={() => setOpen(true)}>Phantom or Solflare</button>;
  return (
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }} role="group" aria-label="Choose a wallet">
      {wallets.length === 0 && <span className="note">No Solana wallet found. Install Phantom, Solflare or Backpack and switch it to devnet.</span>}
      {wallets.map((w) => <WalletOption key={w.name} wallet={w} onDone={() => setOpen(false)} />)}
    </div>
  );
}
