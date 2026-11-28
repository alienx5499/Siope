"use client";
// Sign in with Solana: the wallet signs a plain message (no transaction); the server issues a session.
import { useState } from "react";
import { useSignMessage } from "@solana/react";
import type { UiWalletAccount } from "@wallet-standard/react";
import { siwsMessage } from "@siope/core/model/siws";
import { useAccount } from "@/lib/client/wallet";

function SignInButton({ account, onToken }: { account: UiWalletAccount; onToken: (t: string) => void }) {
  const signMessage = useSignMessage(account);
  const [error, setError] = useState("");
  async function signIn() {
    setError("");
    try {
      await trySignIn();
    } catch (e) {
      const msg = (e as Error).message ?? "";
      setError(/chain id/i.test(msg) ? "Switch your wallet to Solana devnet (Phantom: Settings, Developer settings, Testnet mode), then try again." : msg || "Sign-in was cancelled.");
    }
  }
  async function trySignIn() {
    const { nonce } = await (await fetch("/api/auth/nonce")).json();
    const message = siwsMessage({ domain: window.location.host, address: account.address, nonce, issuedAt: new Date().toISOString() });
    const { signature } = await signMessage({ message: new TextEncoder().encode(message) });
    const res = await fetch("/api/auth/verify", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message, signature: btoa(String.fromCharCode(...signature)) }),
    });
    const body = await res.json();
    if (!res.ok) return setError(body.error);
    onToken(body.token);
  }
  return (
    <>
      <button className="btn ghost" onClick={signIn}>Sign once with your wallet to talk</button>
      {error && <span className="status err"> {error}</span>}
    </>
  );
}

export function SignIn({ onToken }: { onToken: (t: string) => void }) {
  const { account } = useAccount();
  if (!account) return <span className="note">Connect a wallet to sign in.</span>;
  return <SignInButton account={account} onToken={onToken} />;
}
