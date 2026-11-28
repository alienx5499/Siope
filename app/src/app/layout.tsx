import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { THEME_SCRIPT } from "@/lib/theme";
import { Arcs } from "@/components/Arcs";
import "./globals.css";
import "./chrome.css";
import "./pieces.css";
import "./home.css";

const serif = Newsreader({ subsets: ["latin"], variable: "--font-serif", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Siope",
  description: "Devnet prototype of a mutual cover pool that pays a gig worker's day rate when a published order shuts down mobile internet in their district.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>
          <div className="banner">
            <div className="inner">
              <Arcs off />
              <span>Devnet prototype. Payouts are test USDC (tUSDC) with no value. Replays of past shutdowns are labelled REPLAY.</span>
            </div>
          </div>
          <SiteHeader />
          <main>{children}</main>
          <footer className="footer">
            <div className="wrap">
              <div>
                <p>
                  Data: <a href="https://internetshutdowns.in/">SFLC.in Internet Shutdowns Tracker</a>, CC BY-NC-SA 4.0. Non-commercial prototype.
                </p>
                <p>Solana devnet · program Ge8KHe…L5eYh · MIT</p>
              </div>
              <nav aria-label="Footer">
                <Link className="pen-link" href="/">Home</Link>
                <Link className="pen-link" href="/demo">Try the demo</Link>
                <Link className="pen-link" href="/events">Events</Link>
                <Link className="pen-link" href="/pool">Pool</Link>
                <Link className="pen-link" href="/faucet">Faucet</Link>
              </nav>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
