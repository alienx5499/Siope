"use client";
import { useEffect, useRef, useState } from "react";
import { LogoMark } from "./LogoLoader";
import { MIN_SHOWN_MS, SHOW_AFTER_MS } from "./useNoFlash";

const CAP_MS = 1500; // never wait longer than this for fonts or the hero art
const FADE_MS = 280;

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Ms since the overlay was first painted, read from its CSS safety timeout (it runs from first paint, before hydration). */
function paintedFor(el: HTMLElement | null): number {
  for (const a of el?.getAnimations?.() ?? []) {
    if ((a as CSSAnimation).animationName === "ldr-boot-out" && typeof a.currentTime === "number") return a.currentTime;
  }
  return SHOW_AFTER_MS + MIN_SHOWN_MS; // unknown: assume it was seen and may go now
}

function heroDecoded(): Promise<unknown> {
  const hero = [...document.querySelectorAll<HTMLImageElement>(".hero-art img.art")].find((img) => img.offsetParent !== null);
  return hero ? hero.decode().catch(() => {}) : Promise.resolve();
}

/** The first page load: the logo loader over the page, shown only if the load passes SHOW_AFTER_MS (a CSS
 * delay, so it works before hydration), then kept for MIN_SHOWN_MS, then faded out. Mount once in the layout. */
export function BootLoader() {
  const [state, setState] = useState<"shown" | "fading" | "gone">("shown");
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let live = true;
    Promise.race([Promise.all([document.fonts.ready, heroDecoded()]), wait(CAP_MS)])
      .then(() => {
        const painted = paintedFor(ref.current);
        if (painted < SHOW_AFTER_MS) return "gone" as const; // never became visible: drop it with no fade
        return wait(Math.max(0, SHOW_AFTER_MS + MIN_SHOWN_MS - painted)).then(() => "fading" as const);
      })
      .then((next) => {
        if (!live) return;
        setState(next);
        if (next === "fading") return wait(FADE_MS).then(() => live && setState("gone"));
      });
    return () => {
      live = false;
    };
  }, []);

  if (state === "gone") return null;
  return (
    <div ref={ref} className="ldr ldr-boot" data-state={state} role="status" aria-live="polite">
      <span className="ldr-mark">
        <LogoMark />
      </span>
      <p>Opening Siope…</p>
      <noscript>
        <style>{".ldr-boot{display:none}"}</style>
      </noscript>
    </div>
  );
}
