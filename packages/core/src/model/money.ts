// Test USDC amounts: 6 decimals, kept as bigint micro-units everywhere except display.
export const MICRO = 1_000_000n;

export function toMicro(whole: number): bigint {
  return BigInt(Math.round(whole * 1_000_000));
}

export function formatTusdc(micro: bigint): string {
  const whole = micro / MICRO;
  const frac = micro % MICRO;
  const tail = frac === 0n ? "" : `.${frac.toString().padStart(6, "0").replace(/0+$/, "")}`;
  return `${whole.toLocaleString("en-IN")}${tail}`;
}
