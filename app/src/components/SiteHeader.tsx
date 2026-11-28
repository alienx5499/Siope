"use client";
// Full-width header: logo at the left edge, nav with a pen underline on the current page, both
// sign-ins on the right. Below 960px the nav and sign-ins fold into one menu (a single instance of each).
import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectWallet } from "./ConnectWallet";
import { PollarSignIn } from "./PollarSignIn";
import { ThemeSwitch } from "./ThemeSwitch";

const LINKS = [
  ["/demo", "Try the demo"],
  ["/cover", "Buy cover"],
  ["/events", "Events"],
  ["/pool", "Pool"],
  ["/faucet", "Faucet"],
] as const;

export function SiteHeader() {
  const path = usePathname();
  // the menu belongs to the page it was opened on, so it closes by itself after a navigation
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === path;
  const setOpen = (o: boolean) => setOpenOn(o ? path : null);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open]);

  return (
    <header className="masthead">
      <Link href="/" className="wordmark" aria-label="Siope, home">
        <Image className="only-light" src="/logo-light.png" alt="" width={34} height={34} priority />
        <Image className="only-dark" src="/logo-dark.png" alt="" width={34} height={34} priority />
        <span aria-hidden="true">Siope</span>
      </Link>
      <button type="button" className="btn ghost menu-toggle" aria-expanded={open} aria-controls="site-menu" onClick={() => setOpen(!open)}>
        {open ? "Close" : "Menu"}
      </button>
      <div id="site-menu" className="menu-panel" data-open={open}>
        <nav className="nav" aria-label="Main">
          {LINKS.map(([href, label]) => (
            <Link key={href} href={href} className="pen-link" aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        <div className="signin">
          <PollarSignIn />
          <ConnectWallet />
          <ThemeSwitch />
        </div>
      </div>
    </header>
  );
}
