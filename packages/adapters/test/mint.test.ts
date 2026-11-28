import { existsSync } from "node:fs";
import { expect, test } from "bun:test";
import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  generateKeyPairSigner,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
} from "@solana/kit";
import { getMintDecoder, getTokenDecoder, identifyTokenInstruction, TokenInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { FailedTransactionMetadata, LiteSVM } from "litesvm";
import { TUSDC } from "@siope/core/model/token";
import { createTestMint, FAUCET_SUPPLY } from "../src/solana/admin";
import { ata, faucetPda } from "../src/solana/addresses";
import { metadataPda, TOKEN_METADATA_PROGRAM_ADDRESS } from "../src/solana/metadata";
import type { Connection } from "../src/solana/rpc";

const META = { name: TUSDC.name, symbol: TUSDC.symbol, uri: "https://siope.example/token/tusdc.json" };

const isRevoke = (ix: Instruction) =>
  ix.programAddress === TOKEN_PROGRAM_ADDRESS && identifyTokenInstruction(ix.data!) === TokenInstruction.SetAuthority;

function recorder() {
  const txs: Instruction[][] = [];
  const conn = {
    rpc: { getMinimumBalanceForRentExemption: () => ({ send: async () => 1_461_600n }) },
    send: async (_payer: unknown, ixs: Instruction[]) => (txs.push(ixs), "sig"),
  } as unknown as Connection;
  return { txs, conn };
}

test("createTestMint: metadata goes in before the mint authority is revoked", async () => {
  const { txs, conn } = recorder();
  await createTestMint(conn, await generateKeyPairSigner(), META);

  const metaTx = txs.findIndex((ixs) => ixs.some((ix) => ix.programAddress === TOKEN_METADATA_PROGRAM_ADDRESS));
  const revokeTx = txs.findIndex((ixs) => ixs.some(isRevoke));
  expect(metaTx).toBe(0);
  expect(revokeTx).toBeGreaterThan(metaTx);
  expect(txs[metaTx].find((ix) => ix.programAddress === TOKEN_METADATA_PROGRAM_ADDRESS)!.data![0]).toBe(33);
});

test("createTestMint without metadata sends no Metaplex instruction", async () => {
  const { txs, conn } = recorder();
  await createTestMint(conn, await generateKeyPairSigner());
  expect(txs.flat().some((ix) => ix.programAddress === TOKEN_METADATA_PROGRAM_ADDRESS)).toBe(false);
});

// The real Metaplex program, dumped read-only: solana program dump -u devnet metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s target/deploy/mpl_token_metadata.so
const MPL_SO = new URL("../../../target/deploy/mpl_token_metadata.so", import.meta.url).pathname;

test.skipIf(!existsSync(MPL_SO))("litesvm: Metaplex accepts the metadata, supply is fixed, authority gone", async () => {
  const svm = new LiteSVM();
  svm.addProgramFromFile(TOKEN_METADATA_PROGRAM_ADDRESS, MPL_SO);
  const payer = await generateKeyPairSigner();
  svm.airdrop(payer.address, lamports(10_000_000_000n));
  const conn = {
    rpc: { getMinimumBalanceForRentExemption: (n: bigint) => ({ send: async () => svm.minimumBalanceForRentExemption(n) }) },
    async send(signer: typeof payer, ixs: Instruction[]) {
      const msg = pipe(
        createTransactionMessage({ version: 0 }),
        (m) => setTransactionMessageFeePayerSigner(signer, m),
        (m) => setTransactionMessageLifetimeUsingBlockhash({ blockhash: svm.latestBlockhash(), lastValidBlockHeight: 0n }, m),
        (m) => appendTransactionMessageInstructions(ixs, m),
      );
      const r = svm.sendTransaction(await signTransactionMessageWithSigners(msg));
      if (r instanceof FailedTransactionMetadata) throw new Error(r.toString());
      return "ok";
    },
  } as unknown as Connection;

  const mint = await createTestMint(conn, payer, META);

  const meta = svm.getAccount(await metadataPda(mint));
  if (!meta.exists) throw new Error("no metadata account");
  const text = new TextDecoder().decode(meta.data).replaceAll("\0", "");
  for (const s of [META.name, META.symbol, META.uri]) expect(text).toContain(s);

  const m = svm.getAccount(mint);
  if (!m.exists) throw new Error("no mint");
  expect(getMintDecoder().decode(m.data).mintAuthority).toEqual({ __option: "None" });
  const faucet = svm.getAccount(await ata(await faucetPda(), mint));
  if (!faucet.exists) throw new Error("no faucet token account");
  expect(getTokenDecoder().decode(faucet.data).amount).toBe(FAUCET_SUPPLY);
});
