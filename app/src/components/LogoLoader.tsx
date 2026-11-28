"use client";
import type { ReactNode } from "react";
import { useNoFlash } from "./useNoFlash";

// The logo's five shapes, measured from the logo art on a 100-unit square. The three arcs share the seal
// dot's centre (50, 71); angles are degrees from straight up.
const INNER = "M35.15 59.65A18.7 18.7 0 0 1 64.85 59.65"; // r 18.7, -52.6 to 52.6
const MIDDLE = "M28.79 49.79A30 30 0 0 1 71.21 49.79"; // r 30, -45 to 45; pathLength 90 = one unit a degree
const OUTER = "M25.91 36.59A42 42 0 0 1 74.09 36.59"; // r 42, -35 to 35; pathLength 70, a dot every 14 degrees

/** The Siope logo. Unanimated it is the finished logo; the loader classes draw it on in a loop. */
export function LogoMark({ className = "" }: { className?: string }) {
  return (
    <svg className={`logo-mark ${className}`} viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle className="lm-seal" cx="50" cy="71" r="7.9" />
      <path className="lm-draw lm-a1" d={INNER} pathLength={1} />
      <path className="lm-draw lm-a2" d={MIDDLE} pathLength={1} />
      <path className="lm-broken lm-dashes" d={MIDDLE} pathLength={90} />
      <path className="lm-draw lm-a3" d={OUTER} pathLength={1} />
      <path className="lm-broken lm-dots" d={OUTER} pathLength={70} />
      <circle className="lm-ring" cx="50" cy="50" r="40" pathLength={1} transform="rotate(90 50 50)" />
    </svg>
  );
}

export type LogoLoaderProps = {
  /** One plain line saying what is happening, e.g. "Loading confirmed events…". */
  label: string;
  /** False once the work is done. Defaults to true for a Suspense fallback that unmounts by itself. */
  pending?: boolean;
  /** page: a route fallback; panel: 220px tall block; inline: one 36px row under a button. */
  size?: "page" | "panel" | "inline";
  /** Shown once the loader is done (after its minimum time), so the content never jumps in under it. */
  children?: ReactNode;
  className?: string;
};

/** Waits SHOW_AFTER_MS before showing, then stays at least MIN_SHOWN_MS; its box keeps its size while waiting. */
export function LogoLoader({ label, pending = true, size = "page", children = null, className = "" }: LogoLoaderProps) {
  const shown = useNoFlash(pending);
  if (!pending && !shown) return <>{children}</>;
  return (
    <div className={`ldr ldr-${size} ${className}`} data-shown={shown || undefined} role="status" aria-live="polite">
      <span className="ldr-mark">{shown && <LogoMark />}</span>
      <p>{shown ? label : ""}</p>
    </div>
  );
}
