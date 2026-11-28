"use client";
// Recomputes the evidence hash in the browser from the archived snapshot text (`src`).
import { useState } from "react";
import { sha256, toHex } from "@siope/core/model/evidence";

/** `live`: the text is the Firecrawl page as it was at the attest, archived then (the page may have changed since). */
export function EvidenceCheck({ src, onChain, live = false }: { src: string; onChain: string; live?: boolean }) {
  const [result, setResult] = useState<{ hash: string; match: boolean } | null>(null);
  async function check() {
    const text = await (await fetch(src)).text();
    const hash = toHex(await sha256(text));
    setResult({ hash, match: hash === onChain });
  }
  return (
    <div className="panel">
      <h3>Check the evidence yourself</h3>
      <p className="note">
        Downloads the archived tracker snapshot{live ? " (the page as Firecrawl read it at the attest)" : ""} and hashes it with SHA-256 in your browser.
      </p>
      <button className="btn" onClick={check}>Recompute hash</button>
      {result && (
        <p className="status" role="status">
          <span className="mono">{result.hash}</span>
          <br />
          {result.match ? <span className="tag ok">MATCHES ON-CHAIN HASH</span> : <span className="tag replay">DOES NOT MATCH</span>}
        </p>
      )}
      <p className="note">
        <a href={src}>Raw snapshot text</a>
      </p>
    </div>
  );
}
