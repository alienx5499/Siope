import { LogoLoader } from "@/components/LogoLoader";

// Shown while the policy account loads; a fast load never shows it.
export default function Loading() {
  return <LogoLoader label="Reading the policy from devnet…" />;
}
