// Six small notices, one per step, each with its card from the how-it-works set.
import { Notice, type PaperBox } from "./Notice";

// Where the blank paper sits on a card (measured on the 560x590 webp), and whether it has room for the body.
const PAPER: Record<number, [PaperBox, boolean]> = {
  1: [{ left: 28.9, top: 51.7, width: 24.3, height: 29.7, rotate: 2 }, true],
  2: [{ left: 72.3, top: 48.6, width: 13.4, height: 15.1, rotate: -0.8 }, false],
};

const STEPS = [
  ["Buy cover for your district", "Pick your district by its LGD code, a day rate and a term. You get a soulbound policy NFT that cannot be sold or moved."],
  ["A shutdown order is published", "A government order switches off mobile internet in a district, and the SFLC.in tracker records it."],
  ["Firecrawl reads the order page", "Each attestor scrapes the tracker with Firecrawl and hashes the page."],
  ["Two attestors sign the same hash", "The event counts only when both sign the same evidence."],
  ["The program pays, nobody files a claim", "Any crank pays each overlapping policy its day rate for the days lost, once."],
  ["A Hindi voice note reaches the phone", "Voice calls work during data shutdowns, so the worker gets a Hindi voice note."],
] as const;

export function HowItWorks() {
  return (
    <ol className="how">
      {STEPS.map(([title, text], i) => (
        <li key={title}>
          <div className="notice-host">
            {/* eslint-disable-next-line @next/next/no-img-element -- two pre-sized webps; next/image skips widths under 384 here */}
            <img
              src={`/art/how/step-${i + 1}.webp`}
              srcSet={`/art/how/step-${i + 1}-280.webp 280w, /art/how/step-${i + 1}.webp 560w`}
              sizes="(max-width: 520px) 112px, (max-width: 900px) 45vw, 340px"
              alt=""
              width={560}
              height={590}
              loading="lazy"
              decoding="async"
              fetchPriority="low"
            />
            {PAPER[i] && <Notice box={PAPER[i][0]} full={PAPER[i][1]} />}
          </div>
          <div>
            <h3><span className="n" aria-hidden="true">{i + 1}</span>{title}</h3>
            <p>{text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
