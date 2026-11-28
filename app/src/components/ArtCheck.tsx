"use client";
// Fetches the card artwork and checks it against the sha256 stored on chain and in the NFT metadata.
import { useState } from "react";
import { toHex } from "@siope/core/model/evidence";

export function ArtCheck({ artUrl, expected }: { artUrl: string; expected: string }) {
  const [state, setState] = useState<string>("");
  async function check() {
    const bytes = await (await fetch(artUrl)).arrayBuffer();
    const hash = toHex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)));
    setState(hash === expected ? "Artwork matches the on-chain hash." : `Artwork hash ${hash} does not match.`);
  }
  return (
    <p className="note">
      <button className="btn ghost" onClick={check}>Verify artwork hash</button> {state}
    </p>
  );
}
