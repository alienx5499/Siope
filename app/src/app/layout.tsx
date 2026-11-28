import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Link from "next/link";
import { Providers } from "@/components/Providers";
import { SiteHeader } from "@/components/SiteHeader";
import { Arcs } from "@/components/Arcs";
import { BootLoader } from "@/components/BootLoader";
import "./globals.css";
import "./chrome.css";
import "./pieces.css";
import "./home.css";

const serif = Newsreader({ subsets: ["latin"], variable: "--font-serif", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-mono", display: "swap" });

const description = "Devnet prototype of a mutual cover pool that pays a gig worker's day rate when a published order shuts down mobile internet in their district.";
const card = { url: "/og.jpg", width: 1200, height: 630, alt: "Siope: cover for a day's pay when mobile internet is shut down." };

export const metadata: Metadata = {
  metadataBase: new URL(process.env.APP_URL ?? "https://siope.vercel.app"),
  title: "Siope",
  description,
  openGraph: { type: "website", siteName: "Siope", title: "Siope", description, images: [card] },
  twitter: { card: "summary_large_image", title: "Siope", description, images: [card] },
};

// Light only: the browser chrome and form controls match the paper.
export const viewport: Viewport = { themeColor: "#f4efe6", colorScheme: "light" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <BootLoader />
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
