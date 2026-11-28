import { expect, test } from "bun:test";
import { getPolicyEncoder } from "@siope/client";
import { decodeAll } from "../lib/layout";

const policy = getPolicyEncoder().encode({
  pool: "11111111111111111111111111111111" as never,
  holder: "11111111111111111111111111111111" as never,
  nonce: 1n, serial: 1n, districtCode: 208, stateCode: 10,
  mint: "11111111111111111111111111111111" as never,
  dailyCover: 1n, days: 1, startTs: 0n, endTs: 1n, paidDays: 0, status: 0, bump: 255,
});

test("decodeAll counts accounts that fit the new layouts and names the ones that do not", () => {
  const r = decodeAll([
    { address: "ok", data: policy },
    { address: "short", data: policy.slice(0, policy.length - 1) },
    { address: "stranger", data: new Uint8Array(16) },
  ]);
  expect(r.counts).toEqual({ Policy: 1 });
  expect(r.failures.map((f) => f.split(":")[0])).toEqual(["short (Policy)", "stranger"]);
});
