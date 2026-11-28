"use client";
import { PollarRoot } from "@/lib/client/pollar";
import { WalletProvider } from "@/lib/client/wallet";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WalletProvider>
      <PollarRoot>{children}</PollarRoot>
    </WalletProvider>
  );
}
