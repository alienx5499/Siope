/// <reference types="bun" />
// The site has one light theme: every text colour token must read at WCAG AA (4.5:1) on every paper token.
import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const css = readFileSync(join(import.meta.dir, "../src/app/globals.css"), "utf8");
const token = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"))![1];

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

test("one theme only: no dark rules left in the stylesheets", () => {
  for (const f of ["globals.css", "chrome.css", "pieces.css", "home.css"]) {
    expect(readFileSync(join(import.meta.dir, "../src/app", f), "utf8")).not.toContain("prefers-color-scheme");
  }
  expect(css).toContain("color-scheme: light");
});

test.each(["ink", "ink-2", "muted-text", "seal", "ok", "dusk"])("--%s text reads at 4.5:1 on every paper", (text) => {
  for (const paper of ["paper", "paper-2", "sheet"]) expect(contrast(token(text), token(paper))).toBeGreaterThanOrEqual(4.5);
});
