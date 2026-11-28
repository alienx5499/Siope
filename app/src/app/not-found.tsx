import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Arcs } from "@/components/Arcs";

export const metadata: Metadata = { title: "Page not found · Siope" };

export default function NotFound() {
  return (
    <section className="lost">
      <div className="wrap">
        <div className="kicker"><Arcs off /> Error 404</div>
        <h1 style={{ margin: "12px 0 16px", maxWidth: "18ch" }}>No signal at this address.</h1>
        <p className="lede">This page does not exist, or it moved. A policy or event link may have a typo in its address.</p>
        <div className="actions">
          <Link className="btn" href="/">Back to home</Link>
          <Link className="btn ghost" href="/events">Confirmed events</Link>
          <Link className="btn ghost" href="/demo">Try the demo</Link>
        </div>
      </div>
      <div className="lost-scene" aria-hidden="true">
        <Image className="plate-img" src="/art/problem.webp" alt="" width={2400} height={1351} sizes="100vw" />
        <span className="rider" />
      </div>
    </section>
  );
}
