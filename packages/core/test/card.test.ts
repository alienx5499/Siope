import { describe, expect, test } from "bun:test";
import jsQR from "jsqr";
import { renderCard, type PolicyCard } from "../src/model/card/render";
import { qrMatrix } from "../src/model/card/qr";
import { sealParams } from "../src/model/card/seal";

const base: PolicyCard = {
  policy: "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
  serial: 42,
  district: "Muzaffarpur",
  state: "Bihar",
  windowStart: 1_795_000_000,
  windowEnd: 1_795_000_000 + 30 * 86_400,
  dailyCover: 500_000_000n,
  status: "active",
  verifyUrl: "https://siope.app/policy/7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU",
  artHref: "",
};

describe("policy card", () => {
  test("active", () => expect(renderCard(base)).toMatchSnapshot());
  test("paid", () =>
    expect(renderCard({ ...base, status: "paid", paid: { amount: 1_000_000_000n, at: 1_795_200_000 } })).toMatchSnapshot());
  test("expired", () => expect(renderCard({ ...base, status: "expired" })).toMatchSnapshot());

  test("escapes every text field", () => {
    const svg = renderCard({ ...base, district: `<script>"x"&`, artHref: `" onload="alert(1)` });
    expect(svg).not.toContain("<script>");
    expect(svg).toContain("&lt;script&gt;&quot;x&quot;&amp;");
    expect(svg).not.toContain(`" onload="`);
  });

  test("serial is zero-padded", () => expect(renderCard(base)).toContain("No. 000042"));
});

describe("qr", () => {
  test("decodes back to the verify URL", () => {
    const m = qrMatrix(base.verifyUrl);
    const scale = 4;
    const quiet = 4;
    const n = (m.length + quiet * 2) * scale;
    const px = new Uint8ClampedArray(n * n * 4).fill(255);
    m.forEach((row, j) =>
      row.forEach((dark, i) => {
        if (!dark) return;
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const o = (((j + quiet) * scale + dy) * n + (i + quiet) * scale + dx) * 4;
            px[o] = px[o + 1] = px[o + 2] = 0;
          }
      }),
    );
    expect(jsQR(px, n, n)?.data).toBe(base.verifyUrl);
  });
});

describe("seal", () => {
  test("is stable for one address and differs across addresses", () => {
    const a = sealParams(base.policy);
    expect(sealParams(base.policy)).toEqual(a);
    expect(sealParams("9hFPexgXKBoJJJkjHrsaveg15VnyRTThoNyLTSGGJGoY")).not.toEqual(a);
  });
});
