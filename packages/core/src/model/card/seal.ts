// A small guilloché rosette drawn from the policy address, so no two cards share a seal.

/** FNV-1a 32-bit, then xorshift: a stable pseudo-random stream from a string. */
export function seededStream(seed: string): () => number {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  let x = h || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return x / 0x100000000;
  };
}

export type SealParams = { lobes: number[]; depths: number[]; phases: number[] };

export function sealParams(address: string): SealParams {
  const r = seededStream(address);
  const ring = () => ({ lobe: 5 + Math.floor(r() * 11), depth: 0.04 + r() * 0.1, phase: r() * Math.PI * 2 });
  const rings = [ring(), ring(), ring()];
  return {
    lobes: rings.map((g) => g.lobe),
    depths: rings.map((g) => g.depth),
    phases: rings.map((g) => g.phase),
  };
}

function ringPath(cx: number, cy: number, radius: number, lobe: number, depth: number, phase: number): string {
  const steps = 180;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const rr = radius * (1 + depth * Math.sin(lobe * t + phase));
    pts.push(`${(cx + rr * Math.cos(t)).toFixed(1)},${(cy + rr * Math.sin(t)).toFixed(1)}`);
  }
  return `M${pts.join("L")}Z`;
}

/** SVG group for the seal centred at (cx, cy) with outer radius r. */
export function sealSvg(address: string, cx: number, cy: number, r: number, color: string): string {
  const p = sealParams(address);
  const rings = [1, 0.74, 0.5].map((scale, i) =>
    ringPath(cx, cy, r * scale, p.lobes[i], p.depths[i], p.phases[i]),
  );
  const paths = rings.map((d) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="1.6"/>`).join("");
  return `<g opacity="0.9">${paths}<circle cx="${cx}" cy="${cy}" r="${(r * 0.18).toFixed(1)}" fill="${color}"/></g>`;
}
