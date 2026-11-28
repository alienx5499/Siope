import { LogoLoader } from "@/components/LogoLoader";

// Shown when a route takes longer than 300 ms; a fast route never shows it.
export default function Loading() {
  return <LogoLoader label="Reading devnet…" />;
}
