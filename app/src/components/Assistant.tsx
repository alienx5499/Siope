"use client";
// Siope Sahayak: Hindi + English voice helper (ElevenLabs Agents). Speech in and out is handled by the
// agent session itself (its own speech-to-text), so there is no separate transcription step here.
// The agent can prepare an unsigned transaction; only the wallet owner signs it.
import { useEffect, useState } from "react";
import { ConversationProvider, useConversation, useConversationClientTool } from "@elevenlabs/react";
import { useSignTransaction } from "@solana/react";
import type { UiWalletAccount } from "@wallet-standard/react";
import { CHAIN, useAccount } from "@/lib/client/wallet";
import { explorerTx, rpc } from "@/lib/client/tx";
import { usePollarWorker } from "@/lib/client/pollar";
import { SignIn } from "./SignIn";

function WalletSignTool({ account }: { account: UiWalletAccount }) {
  const signTransaction = useSignTransaction(account, CHAIN);
  useConversationClientTool("request_wallet_signature", async (params: Record<string, unknown>) => {
    const bytes = Uint8Array.from(atob(String(params.transaction)), (c) => c.charCodeAt(0));
    const { signedTransaction } = await signTransaction({ transaction: bytes });
    const b64 = btoa(String.fromCharCode(...signedTransaction));
    const sig = await rpc.sendTransaction(b64 as never, { encoding: "base64" }).send();
    return `Signed by the wallet owner and sent: ${explorerTx(sig)}`;
  });
  return null;
}

function Session({ token }: { token: string }) {
  const { account } = useAccount();
  const worker = usePollarWorker();
  const [error, setError] = useState("");
  const conversation = useConversation();
  const live = conversation.status === "connected";

  async function start() {
    setError("");
    const res = await fetch("/api/agent/session");
    const body = await res.json();
    if (!res.ok) return setError(body.error);
    await navigator.mediaDevices.getUserMedia({ audio: true });
    conversation.startSession({ signedUrl: body.signedUrl, dynamicVariables: { session_token: token, wallet: account?.address ?? worker.wallet ?? "" } });
  }

  return (
    <>
      {account && <WalletSignTool account={account} />}
      <button className={`btn${live ? " seal" : ""}`} onClick={live ? conversation.endSession : start}>
        {live ? (conversation.isSpeaking ? "Sahayak is speaking… (tap to end)" : "Listening… (tap to end)") : "बात करें · Talk to Sahayak"}
      </button>
      {error && <p className="status err" role="alert">{error}</p>}
    </>
  );
}

/** A session cookie from an earlier sign-in counts only for the wallet that is connected now. */
function useRestoredToken(wallet: string | null): string {
  const [restored, setRestored] = useState<{ wallet: string; token: string } | null>(null);
  useEffect(() => {
    if (!wallet) return;
    fetch("/api/auth/session").then((r) => (r.ok ? r.json() : null)).then(setRestored, () => setRestored(null));
  }, [wallet]);
  return restored && restored.wallet === wallet ? restored.token : "";
}

export function Assistant({ enabled }: { enabled: boolean }) {
  const [own, setToken] = useState("");
  const { account, restoring } = useAccount();
  const pollarToken = usePollarWorker().token;
  const restored = useRestoredToken(account?.address ?? null);
  // A Pollar sign-in is the same session: the assistant sees the same wallet.
  const token = own || restored || pollarToken;
  return (
    <div className="panel">
      <h3 className="panel-head">
        {/* eslint-disable-next-line @next/next/no-img-element -- small sprite */}
        <img src="/art/sprites/loudspeaker.webp" alt="" width={40} height={41} loading="lazy" />
        Siope Sahayak
      </h3>
      <p className="note">
        Ask in Hindi or English: &ldquo;मेरी पॉलिसी का क्या हाल है?&rdquo; or &ldquo;quote 7 days of cover in Muzaffarpur&rdquo;. It reads back what a transaction does before your wallet asks you to sign. It never signs.
      </p>
      {!enabled ? (
        <p className="status">Voice is off on this deployment: add ELEVENLABS_API_KEY and NEXT_PUBLIC_ELEVENLABS_AGENT_ID.</p>
      ) : restoring ? (
        <p className="note">Reconnecting wallet…</p>
      ) : token ? (
        <ConversationProvider>
          <Session token={token} />
        </ConversationProvider>
      ) : (
        <SignIn onToken={setToken} />
      )}
    </div>
  );
}
