// Reader + writer for one pool, wired the same way by the worker, the scripts and the app.
import type { Address, KeyPairSigner } from "@solana/kit";
import { ChainReader } from "./reader";
import type { Connection } from "./rpc";
import { ChainWriter } from "./writer";

export function poolServices(conn: Connection, pool: Address, attestors: (KeyPairSigner | null)[], cranker: KeyPairSigner, cacheMs = 0) {
  const reader = new ChainReader(conn, pool, cacheMs);
  return { reader, writer: new ChainWriter(conn, reader, attestors, cranker) };
}
