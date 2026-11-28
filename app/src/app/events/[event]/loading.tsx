import { LogoLoader } from "@/components/LogoLoader";

// Shown while the event and its evidence load; a fast load never shows it.
export default function Loading() {
  return <LogoLoader label="Reading the event from devnet…" />;
}
