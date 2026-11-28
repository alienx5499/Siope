// The master card artwork and its sha256 (the hash every policy NFT carries).
import { existsSync } from "node:fs";
import { toHex } from "@siope/core/model/evidence";

const ROOT = new URL("../../", import.meta.url).pathname;
export const ART_CANDIDATES = ["app/public/nft/art.webp", "app/public/nft/art.png", "app/public/nft/placeholder.svg"];

export async function artFile(): Promise<{ path: string; bytes: Uint8Array }> {
  const rel = ART_CANDIDATES.find((p) => existsSync(ROOT + p));
  if (!rel) throw new Error("no card artwork found in app/public/nft/");
  return { path: rel, bytes: new Uint8Array(await Bun.file(ROOT + rel).arrayBuffer()) };
}

export async function artHash(): Promise<{ path: string; bytes: Uint8Array; hex: string }> {
  const f = await artFile();
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", f.bytes as Uint8Array<ArrayBuffer>));
  return { path: f.path, bytes: digest, hex: toHex(digest) };
}
