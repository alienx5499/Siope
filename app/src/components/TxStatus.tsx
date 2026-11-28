import { explorerTx } from "@/lib/client/tx";
import type { TxState } from "./useTx";

export function TxStatus({ state }: { state: TxState }) {
  if (!state.message) return null;
  return (
    <p className={`status${state.error ? " err" : ""}`} role="status">
      {state.message}{" "}
      {state.signature && (
        <a href={explorerTx(state.signature)} target="_blank" rel="noreferrer">
          View on Solana Explorer
        </a>
      )}
    </p>
  );
}
