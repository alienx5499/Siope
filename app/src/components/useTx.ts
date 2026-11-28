"use client";
// One pending/ok/error state for a wallet action.
import { useState } from "react";

export type TxState = { busy: boolean; message: string; error: boolean; signature?: string };

export function useTx() {
  const [state, setState] = useState<TxState>({ busy: false, message: "", error: false });
  /** `fn` may report each step with `progress`; the loader shows that line until the action ends. */
  async function run(label: string, fn: (progress: (message: string) => void) => Promise<string | void>) {
    setState({ busy: true, message: `${label}: confirming the transaction on devnet…`, error: false });
    const progress = (message: string) => setState({ busy: true, message, error: false });
    try {
      const signature = (await fn(progress)) || undefined;
      setState({ busy: false, message: `${label}: done.`, error: false, signature });
    } catch (e) {
      setState({ busy: false, message: (e as Error).message, error: true });
    }
  }
  return { state, run };
}
