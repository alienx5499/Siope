import { explorerTx } from "@/lib/client/tx";
import { LogoLoader } from "./LogoLoader";
import type { TxState } from "./useTx";

// While the transaction confirms: the logo loader with what is happening; then the result line.
export function TxStatus({ state }: { state: TxState }) {
  return (
    <LogoLoader pending={state.busy} size="inline" label={state.message}>
      {state.message && (
        <p className={`status${state.error ? " err" : ""}`} role="status">
          {state.message}{" "}
          {state.signature && (
            <a href={explorerTx(state.signature)} target="_blank" rel="noreferrer">
              View on Solana Explorer
            </a>
          )}
        </p>
      )}
    </LogoLoader>
  );
}
