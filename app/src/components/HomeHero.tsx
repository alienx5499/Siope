// The dusk-town hero: headline on the plate's calm sky, the rider rolling in on the street and the
// tower's arcs pulsing. The scene layer tracks the plate's crop (home.css), so details stay in place.
import Image from "next/image";
import Link from "next/link";
import { Arcs } from "./Arcs";

export function HomeHero() {
  return (
    <section className="hero-art">
      <Image className="art only-light" src="/art/hero-plate-light.webp" alt="A small Indian district town at dusk: a stone stepwell, flat roofs and one tall signal tower" fill priority sizes="100vw" />
      <Image className="art only-dark" src="/art/hero-plate-dark.webp" alt="" fill priority sizes="100vw" />
      <div className="scene" aria-hidden="true">
        <Arcs className="tower-arcs l" />
        <Arcs className="tower-arcs r" />
        <div className="ride">
          {/* eslint-disable-next-line @next/next/no-img-element -- 154x160 sprite, already sized webp */}
          <img className="rider" src="/art/sprites/rider.webp" alt="" width={154} height={160} decoding="async" loading="lazy" fetchPriority="low" />
        </div>
      </div>
      <div className="wrap hero-copy">
        <div className="kicker">Devnet prototype · India · Solana</div>
        <h1>When the internet is switched off, the day&rsquo;s pay should still arrive.</h1>
        <div className="hero-actions">
          <Link className="btn seal" href="/demo">Try the demo</Link>
          <Link className="btn ghost" href="/events">See confirmed events</Link>
        </div>
      </div>
    </section>
  );
}
