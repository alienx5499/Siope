"use client";
import { useAccount } from "@/lib/client/wallet";
import { Replay, type ReplayOption } from "./Replay";

export function DemoReplay({ options }: { options: ReplayOption[] }) {
  const { account } = useAccount();
  const sorted = [...options].sort((a, b) => (a.trackerId === "1511" ? -1 : b.trackerId === "1511" ? 1 : 0));
  return <Replay options={sorted} wallet={account?.address} />;
}
