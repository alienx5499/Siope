// Blob storage: Supabase Storage when configured, else files under a local folder served by the app.
import { createClient } from "@supabase/supabase-js";
import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { BlobStore, TextCache } from "@siope/core/flows/interfaces";

export class LocalStore implements BlobStore {
  constructor(
    private readonly root: string,
    private readonly publicBase: string,
  ) {}

  async put(path: string, bytes: Uint8Array): Promise<string> {
    const file = join(this.root, path);
    await mkdir(dirname(file), { recursive: true });
    await writeFile(file, bytes);
    return `${this.publicBase}/${path}`;
  }

  has(path: string): Promise<boolean> {
    return access(join(this.root, path)).then(() => true, () => false);
  }

  url(path: string): Promise<string> {
    return Promise.resolve(`${this.publicBase}/${path}`);
  }
}

/** A private bucket hands out signed URLs that expire after this many seconds. */
export const SIGNED_URL_SECS = 3600;

export class SupabaseStore implements BlobStore {
  private readonly client;
  constructor(
    url: string,
    serviceKey: string,
    private readonly bucket: string,
    private readonly isPrivate = false,
  ) {
    this.client = createClient(url, serviceKey, { auth: { persistSession: false } });
  }

  async put(path: string, bytes: Uint8Array, contentType: string): Promise<string> {
    const { error } = await this.client.storage.from(this.bucket).upload(path, bytes, { contentType, upsert: true });
    if (error) throw new Error(`Supabase upload failed for ${path}: ${error.message}`);
    return this.url(path);
  }

  async has(path: string): Promise<boolean> {
    const { data, error } = await this.client.storage.from(this.bucket).exists(path);
    return !error && data;
  }

  async url(path: string): Promise<string> {
    const files = this.client.storage.from(this.bucket);
    if (!this.isPrivate) return files.getPublicUrl(path).data.publicUrl;
    const { data, error } = await files.createSignedUrl(path, SIGNED_URL_SECS);
    if (error) throw new Error(`Supabase signed URL failed for ${path}: ${error.message}`);
    return data.signedUrl;
  }
}

/** Creates each bucket, or sets its visibility if it exists (setup script). */
export async function ensureBuckets(url: string, serviceKey: string, buckets: readonly { id: string; public: boolean }[]): Promise<void> {
  const storage = createClient(url, serviceKey, { auth: { persistSession: false } }).storage;
  for (const b of buckets) {
    const found = await storage.getBucket(b.id);
    const { error } = found.data ? await storage.updateBucket(b.id, { public: b.public }) : await storage.createBucket(b.id, { public: b.public });
    if (error) throw new Error(`bucket ${b.id}: ${error.message}`);
  }
}

export function storeFromEnv(bucket: string, localRoot: string, localBase: string, isPrivate = false): BlobStore {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? new SupabaseStore(url, key, bucket, isPrivate) : new LocalStore(localRoot, localBase);
}

/** One text file per key in a folder (`<dir>/<key><ext>`); the tracker's raw markdown cache. */
export class DirCache implements TextCache {
  constructor(
    private readonly dir: string,
    private readonly ext = ".md",
  ) {}

  get(key: string): Promise<string | null> {
    return readFile(join(this.dir, key + this.ext), "utf8").catch(() => null);
  }

  async put(key: string, text: string): Promise<void> {
    await mkdir(this.dir, { recursive: true });
    await writeFile(join(this.dir, key + this.ext), text);
  }

  async keys(): Promise<string[]> {
    const names = await readdir(this.dir).catch(() => [] as string[]);
    return names.filter((n) => n.endsWith(this.ext)).map((n) => n.slice(0, -this.ext.length));
  }
}
