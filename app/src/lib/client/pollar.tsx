"use client";
// Pollar sign-in for workers without a wallet app: Google or email gives a Pollar-managed Solana wallet.
// The server verifies the Pollar access token and issues the same session a wallet sign-in gets.
import { createContext, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { PollarProvider, usePollar } from "@pollar/react";
import "@pollar/react/styles.css";

const KEY = process.env.NEXT_PUBLIC_POLLAR_KEY ?? "";
const CALLBACK = "/auth/pollar/callback";

export type PaymentRequest = { destination: string; amount: string; mint: string };

type Worker = {
  enabled: boolean;
  /** The Pollar wallet the server verified, once signed in. */
  wallet: string | null;
  /** Our session token (for the voice assistant), once signed in. */
  token: string;
  error: string;
  signIn(): void;
  signOut(): void;
  /** Sends tUSDC from the Pollar wallet; Pollar shows the transfer and waits for the user's yes. Returns the signature. */
  pay(p: PaymentRequest): Promise<string>;
};

const off: Worker = { enabled: false, wallet: null, token: "", error: "", signIn: () => {}, signOut: () => {}, pay: () => Promise.reject(new Error("Pollar is off")) };
const SIGNED_OUT = { wallet: null as string | null, token: "", error: "" };
const WorkerContext = createContext<Worker>(off);
export const usePollarWorker = () => useContext(WorkerContext);

export async function postJson<T>(url: string, body?: unknown): Promise<{ ok: boolean; status: number; body: T & { error?: string } }> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body ?? {}) });
  return { ok: res.ok, status: res.status, body: await res.json() };
}

function Bridge({ publish }: { publish: (w: Worker) => void }) {
  const p = usePollar();
  const [verified, setSession] = useState(SIGNED_OUT);
  const authed = p.isAuthenticated && p.verified;
  // Signing out of Pollar ends the worker's Siope identity in the UI at once.
  const session = authed ? verified : SIGNED_OUT;

  useEffect(() => {
    if (!authed) return;
    const state = p.getClient().getAuthState();
    if (state.step !== "authenticated") return;
    postJson<{ wallet: string; token: string }>("/api/auth/pollar", { token: state.session.token.accessToken }).then(
      (r) => setSession(r.ok ? { wallet: r.body.wallet, token: r.body.token, error: "" } : { ...SIGNED_OUT, error: r.body.error ?? "Pollar sign-in failed" }),
      (e: Error) => setSession({ ...SIGNED_OUT, error: e.message }),
    );
  }, [authed, p]);

  const value = useMemo<Worker>(
    () => ({
      enabled: true,
      ...session,
      signIn: p.openLoginModal,
      signOut: p.logout,
      async pay({ destination, amount, mint }) {
        const out = await p.sendPayment({ chain: "SOLANA", destination, amount, mint });
        if (out.status === "success" || out.status === "pending") return out.hash;
        if (out.status === "cosign_pending") throw new Error("Approve the payment on your device, then try again.");
        throw new Error("Pollar could not send the payment.");
      },
    }),
    [session, p],
  );
  useEffect(() => publish(value), [value, publish]);
  return null;
}

const noop = () => () => {};
/** The Pollar client needs browser storage, so it only starts after hydration. */
const useIsClient = () => useSyncExternalStore(noop, () => true, () => false);

/** The SDK (login modal, payment confirmation) lives beside the page; the page reads the worker context. */
export function PollarRoot({ children }: { children: ReactNode }) {
  const [worker, setWorker] = useState<Worker>(off);
  const client = useIsClient();
  return (
    <WorkerContext.Provider value={worker}>
      {children}
      {KEY && client && (
        <PollarProvider client={{ apiKey: KEY, oauthRedirectUri: `${window.location.origin}${CALLBACK}` }}>
          <Bridge publish={setWorker} />
        </PollarProvider>
      )}
    </WorkerContext.Provider>
  );
}
