import { describe, expect, test } from "bun:test";
import { evidenceArchive, evidencePath, findEvidence } from "../src/evidence";

function memStore() {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    put: async (path: string, bytes: Uint8Array) => (files.set(path, bytes), `mem://${path}`),
    has: async (path: string) => files.has(path),
    url: async (path: string) => `mem://${path}`,
  };
}

describe("evidence archive", () => {
  test("stores the exact text under its hash and finds it again without an index", async () => {
    const store = memStore();
    const sha = "ab".repeat(32);
    await evidenceArchive(store, null)({ trackerId: "1511", sha256: sha, sourceUrl: "https://x/1511", text: "पाठ text" });
    expect(new TextDecoder().decode(store.files.get(evidencePath(sha)))).toBe("पाठ text");
    expect(await findEvidence(store, null, sha)).toEqual({ url: `mem://live/${sha}.md` });
    expect(await findEvidence(store, null, "cd".repeat(32))).toBeNull();
  });
});
