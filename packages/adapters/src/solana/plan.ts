// A Connection that reads from the cluster but prints each transaction instead of sending it (`--dry-run`).
import type { Instruction, TransactionSigner } from "@solana/kit";
import { SIOPE_PROGRAM_ADDRESS, identifySiopeInstruction, SiopeInstruction } from "@siope/client";
import { identifySystemInstruction, SystemInstruction, SYSTEM_PROGRAM_ADDRESS } from "@solana-program/system";
import {
  ASSOCIATED_TOKEN_PROGRAM_ADDRESS,
  AssociatedTokenInstruction,
  identifyAssociatedTokenInstruction,
  identifyTokenInstruction,
  TokenInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { TOKEN_METADATA_PROGRAM_ADDRESS } from "./metadata";
import type { Connection } from "./rpc";

const NAMERS: Record<string, (data: Uint8Array) => string> = {
  [SIOPE_PROGRAM_ADDRESS]: (d) => `siope.${SiopeInstruction[identifySiopeInstruction(d)]}`,
  [SYSTEM_PROGRAM_ADDRESS]: (d) => `system.${SystemInstruction[identifySystemInstruction(d)]}`,
  [TOKEN_PROGRAM_ADDRESS]: (d) => `token.${TokenInstruction[identifyTokenInstruction(d)]}`,
  [ASSOCIATED_TOKEN_PROGRAM_ADDRESS]: (d) => `ata.${AssociatedTokenInstruction[identifyAssociatedTokenInstruction(d)]}`,
  [TOKEN_METADATA_PROGRAM_ADDRESS]: (d) => (d[0] === 33 ? "metaplex.CreateMetadataAccountV3" : `metaplex.#${d[0]}`),
};

export const instructionName = (ix: Instruction) => NAMERS[ix.programAddress]?.(ix.data as Uint8Array) ?? ix.programAddress;

export type Planner = Connection & { planned: () => number };

export function planningConnection(conn: Connection, print: (line: string) => void = console.log): Planner {
  let n = 0;
  return {
    rpc: conn.rpc,
    async send(payer: TransactionSigner, instructions: Instruction[]) {
      n += 1;
      print(`[dry-run] tx ${n} (payer ${payer.address}): ${instructions.map(instructionName).join(", ")}`);
      return `dry-run-${n}`;
    },
    planned: () => n,
  };
}
