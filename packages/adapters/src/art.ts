// Master card artwork storage, switchable with ART_STORE=irys|supabase (default supabase; local files until keys exist).
import type { BlobStore } from "@siope/core/flows/interfaces";

export interface ArtStore {
  readonly name: string;
  upload(bytes: Uint8Array, contentType: string): Promise<string>;
}

/** The parts of the Irys uploader we use, so tests can stand in for the network. */
export type IrysClient = {
  getPrice(bytes: number): Promise<{ toString(): string }>;
  fund(amount: { toString(): string }): Promise<unknown>;
  upload(data: Buffer, opts: { tags: { name: string; value: string }[] }): Promise<{ id: string }>;
};

export class IrysArtStore implements ArtStore {
  readonly name = "irys";
  constructor(
    private readonly client: () => Promise<IrysClient>,
    private readonly gateway = "https://devnet.irys.xyz",
  ) {}

  async upload(bytes: Uint8Array, contentType: string): Promise<string> {
    const irys = await this.client();
    await irys.fund(await irys.getPrice(bytes.length));
    const receipt = await irys.upload(Buffer.from(bytes), { tags: [{ name: "Content-Type", value: contentType }, { name: "App-Name", value: "Siope" }] });
    return `${this.gateway}/${receipt.id}`;
  }
}

/** Irys devnet, paid with devnet SOL from the given base58 secret key. */
export function irysDevnet(secretKeyBase58: string, rpcUrl: string): () => Promise<IrysClient> {
  return async () => {
    const { Uploader } = await import("@irys/upload");
    const { Solana } = await import("@irys/upload-solana");
    return (await Uploader(Solana).withWallet(secretKeyBase58).withRpc(rpcUrl).devnet()) as unknown as IrysClient;
  };
}

/** Supabase Storage (or local files) through the same BlobStore the app uses. */
export class BlobArtStore implements ArtStore {
  constructor(
    readonly name: string,
    private readonly store: Pick<BlobStore, "put">,
  ) {}

  upload(bytes: Uint8Array, contentType: string): Promise<string> {
    const ext = contentType.split("/")[1]?.replace("svg+xml", "svg") ?? "bin";
    return this.store.put(`master/art.${ext}`, bytes, contentType);
  }
}
