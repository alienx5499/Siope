import { expect, test } from "bun:test";
import { BlobArtStore, IrysArtStore, type IrysClient } from "../src/art";

test("irys: funds the quoted price, uploads with content type, returns gateway URL", async () => {
  const calls: string[] = [];
  const client: IrysClient = {
    getPrice: async (n) => (calls.push(`price:${n}`), { toString: () => "42" }),
    fund: async (a) => calls.push(`fund:${a.toString()}`),
    upload: async (_d, o) => (calls.push(`upload:${o.tags[0].value}`), { id: "abc" }),
  };
  const url = await new IrysArtStore(async () => client).upload(new Uint8Array(10), "image/webp");
  expect(url).toBe("https://devnet.irys.xyz/abc");
  expect(calls).toEqual(["price:10", "fund:42", "upload:image/webp"]);
});

test("blob store: writes master/art.<ext>", async () => {
  let path = "";
  const store = { put: async (p: string) => ((path = p), `https://files/${p}`) };
  expect(await new BlobArtStore("supabase", store).upload(new Uint8Array(1), "image/svg+xml")).toBe("https://files/master/art.svg");
  expect(path).toBe("master/art.svg");
});
