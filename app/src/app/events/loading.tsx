import { LogoLoader } from "@/components/LogoLoader";

// Shown while the event list reads devnet; a fast load never shows it.
export default function Loading() {
  return <LogoLoader label="Loading confirmed events…" />;
}
