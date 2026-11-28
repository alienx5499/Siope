import { Arcs } from "@/components/Arcs";

// Shown while a page reads the chain: the arcs come up, break into dots and come back.
export default function Loading() {
  return (
    <div className="loader" role="status">
      <Arcs />
      <p>Reading devnet…</p>
    </div>
  );
}
