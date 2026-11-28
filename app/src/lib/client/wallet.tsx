"use client";
// Wallet state: which Wallet Standard account is connected, and a signer for it on devnet.
// The chosen wallet's name is remembered, so a reload reconnects silently if the wallet still trusts the site.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { useConnect, useWallets, type UiWallet, type UiWalletAccount } from "@wallet-standard/react";
import { useWalletAccountTransactionSendingSigner } from "@solana/react";
import type { TransactionSendingSigner } from "@solana/kit";

export const CHAIN = "solana:devnet" as const;
const SAVED = "siope_wallet";
const RESTORE_WAIT_MS = 1500;

type WalletState = {
  account: UiWalletAccount | null;
  /** True while a remembered wallet is being reconnected after a reload. */
  restoring: boolean;
  /** Pass the wallet's name on connect so a reload can reconnect it; null signs out and forgets it. */
  setAccount: (a: UiWalletAccount | null, walletName?: string) => void;
};
const AccountContext = createContext<WalletState>({ account: null, restoring: false, setAccount: () => {} });
const SignerContext = createContext<TransactionSendingSigner | null>(null);

const noSubscribe = () => () => {};
const storage = {
  read: () => { try { return localStorage.getItem(SAVED); } catch { return null; } },
  write: (name: string | null) => { try { if (name) localStorage.setItem(SAVED, name); else localStorage.removeItem(SAVED); } catch { /* private mode */ } },
};

function SignerBridge({ account, children }: { account: UiWalletAccount; children: ReactNode }) {
  const signer = useWalletAccountTransactionSendingSigner(account, CHAIN);
  return <SignerContext.Provider value={signer}>{children}</SignerContext.Provider>;
}

/** Asks the remembered wallet for its account without a popup (silent connect). */
function Restore({ wallet, onDone }: { wallet: UiWallet; onDone: (a: UiWalletAccount | null) => void }) {
  const [, connect] = useConnect(wallet);
  useEffect(() => {
    if (wallet.accounts[0]) return onDone(wallet.accounts[0]);
    // useConnect forwards the input to standard:connect; silent is part of that standard but omitted from its type.
    connect({ silent: true } as never).then((a) => onDone(a[0] ?? null), () => onDone(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- run once per remembered wallet
  }, [wallet.name]);
  return null;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const wallets = useWallets();
  const [picked, setRaw] = useState<UiWalletAccount | null>(null);
  // Server render has no storage: null there, the remembered name after hydration.
  const saved = useSyncExternalStore(noSubscribe, storage.read, () => null);
  const [restoreDone, setRestoreDone] = useState(false);
  const restoring = !!saved && !restoreDone;

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setRestoreDone(true), RESTORE_WAIT_MS); // wallet extension never registered
    return () => clearTimeout(t);
  }, [saved]);

  const setAccount = useCallback((a: UiWalletAccount | null, walletName?: string) => {
    setRaw(a);
    if (!a) storage.write(null);
    else if (walletName) storage.write(walletName);
  }, []);

  const finishRestore = useCallback((a: UiWalletAccount | null) => {
    if (a) setRaw(a);
    else storage.write(null);
    setRestoreDone(true);
  }, []);

  // Disconnected or removed inside the wallet itself: the remembered wallet no longer lists the account.
  const dropped = !!picked && wallets.some((w) => w.name === saved) && !wallets.some((w) => w.accounts.some((x) => x.address === picked.address));
  const account = dropped ? null : picked;

  const toRestore = restoring && !account && saved ? wallets.find((w) => w.name === saved && w.chains.includes(CHAIN)) : undefined;
  const value = useMemo(() => ({ account, restoring: restoring && !account, setAccount }), [account, restoring, setAccount]);
  return (
    <AccountContext.Provider value={value}>
      {toRestore && <Restore wallet={toRestore} onDone={finishRestore} />}
      {account ? (
        <SignerBridge key={account.address} account={account}>
          {children}
        </SignerBridge>
      ) : (
        children
      )}
    </AccountContext.Provider>
  );
}

export const useAccount = () => useContext(AccountContext);
export const useSigner = () => useContext(SignerContext);
