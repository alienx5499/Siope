import { expect, test } from "bun:test";
import { generateKeyPairSigner } from "@solana/kit";
import { getTransferSolInstruction } from "@solana-program/system";
import { createMetadataIx } from "../src/solana/metadata";
import { planningConnection } from "../src/solana/plan";
import type { Connection } from "../src/solana/rpc";

test("planning connection prints named instructions and never sends", async () => {
  const real = { rpc: {}, send: () => Promise.reject(new Error("must not send")) } as unknown as Connection;
  const lines: string[] = [];
  const plan = planningConnection(real, (l) => lines.push(l));
  const payer = await generateKeyPairSigner();
  const meta = await createMetadataIx(payer.address, payer, { name: "n", symbol: "s", uri: "u" });
  const transfer = getTransferSolInstruction({ source: payer, destination: payer.address, amount: 1n });
  expect(await plan.send(payer, [transfer, meta])).toBe("dry-run-1");
  expect(plan.planned()).toBe(1);
  expect(lines[0]).toContain("system.TransferSol, metaplex.CreateMetadataAccountV3");
});
