// Sign-In With Solana message: built and checked as plain text (no crypto here).
export type SiwsFields = { domain: string; address: string; nonce: string; issuedAt: string };

export function siwsMessage(f: SiwsFields): string {
  return [
    `${f.domain} wants you to sign in with your Solana account:`,
    f.address,
    "",
    "Sign in to Siope to see your voice notes and policy cards. This costs nothing and signs no transaction.",
    "",
    // Local dev serves plain http on localhost; Supabase accepts http only for localhost.
    `URI: ${/^localhost(:\d+)?$/.test(f.domain) ? "http" : "https"}://${f.domain}`,
    "Version: 1",
    // Supabase Web3 sign-in only accepts solana:(main|dev|test|local)net here.
    "Chain ID: solana:devnet",
    `Nonce: ${f.nonce}`,
    `Issued At: ${f.issuedAt}`,
  ].join("\n");
}

export function parseSiws(message: string): SiwsFields | null {
  const lines = message.split("\n");
  const domain = lines[0]?.match(/^(\S+) wants you to sign in with your Solana account:$/)?.[1];
  const field = (k: string) => lines.find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2);
  const nonce = field("Nonce");
  const issuedAt = field("Issued At");
  if (!domain || !lines[1] || !nonce || !issuedAt) return null;
  return { domain, address: lines[1], nonce, issuedAt };
}

/** A message is acceptable for this domain and nonce if it is fresh (10 minutes). */
export function siwsAcceptable(f: SiwsFields, expect: { domain: string; nonce: string; now: number }): boolean {
  const age = expect.now - Date.parse(f.issuedAt);
  return f.domain === expect.domain && f.nonce === expect.nonce && age >= -60_000 && age < 600_000;
}
