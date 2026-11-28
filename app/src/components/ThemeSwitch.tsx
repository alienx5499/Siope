"use client";
// Light or dark by hand; with no choice saved the page follows the system. The choice is applied
// before paint by THEME_SCRIPT (lib/theme.ts) in the layout, so there is no flash. The icon follows
// the theme through CSS (.only-light / .only-dark), so the button needs no state.
import { THEME_KEY } from "@/lib/theme";

function flip() {
  const root = document.documentElement;
  const set = root.dataset.theme;
  const dark = set ? set === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  const next = dark ? "light" : "dark";
  root.dataset.theme = next;
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // private window: the choice lasts until reload
  }
}

export function ThemeSwitch() {
  return (
    <button type="button" className="theme-switch" onClick={flip} aria-label="Switch between light and dark theme">
      <svg className="only-light" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
      <svg className="only-dark" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" /></svg>
    </button>
  );
}
