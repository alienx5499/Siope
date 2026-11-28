"use client";
// One pending/ok/error state for a wallet action.
import { useState } from "react";

export type TxState = { busy: boolean; message: string; error: boolean; signature?: string };

export function useTx() {
  const [state, setState] = useState<TxState>({ busy: false, message: "", error: false });
  async function run(label: string, fn: () => Promise<string | void>) {
    setState({ busy: true, message: `${label}: confirming the transaction on devnet…`, error: false });
    try {
      const signature = (await fn()) || undefined;
      setState({ busy: false, message: `${label}: done.`, error: false, signature });
    } catch (e) {
      setState({ busy: false, message: (e as Error).message, error: true });
    }
  }
  return { state, run };
}
