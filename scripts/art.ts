// Uploads the master card artwork (ART_STORE=irys|supabase, default supabase) and records its sha256 on both pools.
// Idempotent: skips the upload when the same art was already stored with the same store.
import { readFile } from "node:fs/promises";
import { getBase58Decoder } from "@solana/kit";
import { BlobArtStore, IrysArtStore, irysDevnet, type ArtStore } from "@siope/adapters/art";
import { setDisplay } from "@siope/adapters/solana/admin";
import { storeFromEnv } from "@siope/adapters/store";
import { CLUSTERS } from "@siope/adapters/solana/rpc";
import { arg, context, log } from "./lib/context";
import { artFile, artHash } from "./lib/art";

const ROOT = new URL("../", import.meta.url).pathname;
const ctx = await context(arg("cluster", "devnet"));
const dep = ctx.dep as typeof ctx.dep & { artUrl?: string; artStore?: string; artType?: string };
const kind = process.env.ART_STORE ?? "supabase";

async function store(): Promise<ArtStore> {
  if (kind === "irys") {
    const secret = getBase58Decoder().decode(new Uint8Array(JSON.parse(await readFile(`${ROOT}.keys/deployer.json`, "utf8"))));
    return new IrysArtStore(irysDevnet(secret, CLUSTERS[ctx.cluster]?.rpc ?? CLUSTERS.devnet.rpc));
  }
  return new BlobArtStore("supabase", storeFromEnv("policy-cards", `${ROOT}app/public/files`, `${process.env.APP_URL ?? ""}/files`));
}

const file = await artFile();
const hash = await artHash();
const type = file.path.endsWith(".svg") ? "image/svg+xml" : file.path.endsWith(".png") ? "image/png" : "image/webp";
// setup records the hash before any upload, so the stored type must match too
if (dep.artSha256 === hash.hex && dep.artStore === kind && dep.artUrl && dep.artType === type) {
  log.info("art already stored", { url: dep.artUrl });
} else {
  dep.artUrl = await (await store()).upload(file.bytes, type);
  dep.artStore = kind;
  dep.artType = type;
  dep.artSha256 = hash.hex;
  log.info("art uploaded", { store: kind, url: dep.artUrl, sha256: hash.hex, file: file.path });
}
const uriBase = process.env.APP_URL ?? "https://siope.vercel.app";
for (const pool of Object.values(dep.pools ?? {})) await setDisplay(ctx.conn, ctx.deployer, pool, uriBase, hash.bytes);
await ctx.save();
if (ctx.cluster === "devnet") await Bun.write(`${ROOT}app/src/deployment.json`, `${JSON.stringify(dep, null, 2)}\n`);
log.info("art hash recorded on pools", { sha256: hash.hex });
