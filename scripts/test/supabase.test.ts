import { expect, test } from "bun:test";
import { mergeAllowList, projectRef, signInUrls } from "../supabase";
import { siwsMessage } from "@siope/core/model/siws";

test("sign-in URLs keep what the project already allows and add the app hosts once", () => {
  const add = signInUrls("https://siope.example/");
  expect(add).toEqual(["http://localhost:3000", "http://localhost:3000/**", "https://siope.example", "https://siope.example/**"]);
  expect(mergeAllowList("https://old.example, http://localhost:3000", add)).toBe(
    "https://old.example,http://localhost:3000,http://localhost:3000/**,https://siope.example,https://siope.example/**",
  );
  expect(projectRef("https://abcd1234.supabase.co")).toBe("abcd1234");
});

test("SIWS message uses the network id and URI scheme Supabase Web3 sign-in accepts", () => {
  const f = { address: "4wVzr6kPw4Vhg55WJ9AR391dxRprhPoem5ZkBuWUKmZJ", nonce: "n", issuedAt: "2026-11-28T00:00:00Z" };
  expect(siwsMessage({ ...f, domain: "localhost:3000" })).toContain("URI: http://localhost:3000\n");
  expect(siwsMessage({ ...f, domain: "siope.example" })).toContain("URI: https://siope.example\n");
  expect(siwsMessage({ ...f, domain: "siope.example" })).toContain("Chain ID: solana:devnet");
});
