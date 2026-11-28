"use client";
import { useEffect, useState } from "react";

/** A load shorter than this never shows a loader. */
export const SHOW_AFTER_MS = 300;
/** Once shown, a loader stays at least this long, so it never blinks. */
export const MIN_SHOWN_MS = 500;

/** True while a loader for `pending` work should be on screen. */
export function useNoFlash(pending: boolean): boolean {
  const [shownAt, setShownAt] = useState<number | null>(null);
  useEffect(() => {
    if (pending && shownAt === null) {
      const timer = setTimeout(() => setShownAt(performance.now()), SHOW_AFTER_MS);
      return () => clearTimeout(timer);
    }
    if (!pending && shownAt !== null) {
      const timer = setTimeout(() => setShownAt(null), Math.max(0, shownAt + MIN_SHOWN_MS - performance.now()));
      return () => clearTimeout(timer);
    }
  }, [pending, shownAt]);
  return shownAt !== null;
}
