import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Newsreader } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { Providers } from "@/components/Providers";
import { ConnectWallet } from "@/components/ConnectWallet";
import { PollarSignIn } from "@/components/PollarSignIn";
import "./globals.css";

const serif = Newsreader({ subsets: ["latin"], variable: "--font-serif", display: "swap" });
const sans = IBM_Plex_Sans({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-sans", display: "swap" });
const mono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "Siope",
  description: "Devnet prototype of a mutual cover pool that pays a gig worker's day rate when a published order shuts down mobile internet in their district.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${serif.variable} ${sans.variable} ${mono.variable}`}>
      <body>
        <Providers>
          <div className="banner">
            <div className="wrap">Devnet prototype. Payouts are test USDC (tUSDC) with no value. Replays of past shutdowns are labelled REPLAY.</div>
          </div>
          <header className="masthead">
            <div className="wrap">
              <Link href="/" className="wordmark">
                <Image className="mark light" src="/logo-light.png" alt="" width={30} height={30} priority />
                <Image className="mark dark" src="/logo-dark.png" alt="" width={30} height={30} priority />
                Siope
              </Link>
              <nav className="nav" aria-label="Main">
                <Link href="/demo">Try the demo</Link>
                <Link href="/cover">Buy cover</Link>
                <Link href="/events">Events</Link>
                <Link href="/pool">Pool</Link>
                <Link href="/faucet">Faucet</Link>
              </nav>
              <div className="signin">
                <PollarSignIn />
                <ConnectWallet />
              </div>
            </div>
          </header>
          <main>{children}</main>
          <footer className="footer">
            <div className="wrap">
              <span>
                Data: <a href="https://internetshutdowns.in/">SFLC.in Internet Shutdowns Tracker</a>, CC BY-NC-SA 4.0. Non-commercial prototype.
              </span>
              <span>Solana devnet · program Ge8KHe…L5eYh · MIT</span>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
