"use client";
import { WalletProvider } from "@/lib/client/wallet";

export function Providers({ children }: { children: React.ReactNode }) {
  return <WalletProvider>{children}</WalletProvider>;
}
