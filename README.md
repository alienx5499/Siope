<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.png">
    <img src="docs/images/logo-light.png" alt="Siope logo: a ring around one solid signal arc, one dashed arc and one dotted arc above a seal-red dot" width="140" height="140">
  </picture>
  <br>
  Siope
</h1>

<p align="center"><b>When the internet is switched off, the day's pay still arrives.</b></p>

<p align="center"><a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-a8322a?style=flat-square" alt="MIT license"></a> <a href="https://explorer.solana.com/address/Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh?cluster=devnet"><img src="https://img.shields.io/badge/Solana-devnet-14F195?style=flat-square&logo=solana&logoColor=white" alt="Program on Solana devnet"></a></p>

<picture>
  <img src="https://github.com/user-attachments/assets/d2d43abf-e935-45fc-af3d-7a7ba3bc5ef7" alt="A small Indian district town at dusk with a stone stepwell, flat roofs, a closed tea stall and one tall signal tower, with the title Siope set in the empty sky">
</picture>

**Siope is a devnet prototype of a mutual cover pool for gig workers in India. A worker buys day-rate cover for their district. When a published government order shuts down mobile internet there, two attestors read the order from the public SFLC.in tracker with Firecrawl, both sign the same evidence hash on Solana, and the program pays every matching policy. Nobody files a claim, and a Hindi voice note follows, because voice calls still work when mobile data is cut. On devnet, a replay of a real 52-hour Kapurthala shutdown paid a 70 tUSDC policy 1,500 tUSDC with no claim filed.**

Built for the Dev3pack Global Hackathon 2026 (Solana).


<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/built-with-dark.png"><img src="docs/images/built-with.png" alt="Built with Solana, Anchor, Rust, TypeScript, Bun, Next.js, Pollar, Firecrawl, ElevenLabs, Supabase and Vercel" width="860"></picture></p>

- **Live demo:** https://siope.vercel.app (Solana devnet; Vercel, Mumbai region)
- **Video (2:56):** https://youtu.be/5iPkFwGZ1lo
- **Repo:** https://github.com/alienx5499/Siope
- **Program (devnet):** [`Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh`](https://explorer.solana.com/address/Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh?cluster=devnet)

<!-- VIDEO_EMBED: paste the GitHub video attachment URL on its own line here -->

Everything runs on Solana devnet. Payouts are in tUSDC, a test token I minted with no value. Replays of real past shutdowns are labelled REPLAY on chain and on screen.

| At a glance |  |
| --- | --- |
| Trigger | A shutdown order on the SFLC.in tracker, confirmed by 2 of 2 attestors who sign the same SHA-256 of the page ([why it cannot fail silently](#why-it-cannot-fail-silently)) |
| Payout | Day rate x lost days (a started day counts), at most 3 days per shutdown and the days left on the cover, once per policy and event ([what it does](#what-it-does)) |
| Devnet run | Faucet, buy, REPLAY of a real Kapurthala shutdown, two attests, 1,500 tUSDC paid ([measured](#measured-the-devnet-run)) |
| Data | All 935 SFLC.in records scraped with Firecrawl; 2,929 of 2,954 district names matched to LGD codes ([measured](#measured-the-dataset)) |
| Pricing | Each of 790 districts priced from its own shutdown history: 2% floor, 10.44% for the worst ([risk pricing](#risk-based-pricing)) |
| Voice agent | Answers in the language you ask in, Hindi or English; quotes cover, reads your policies and the shutdown events in both pools (replays called out as REPLAY), and reads an unsigned transaction back before your wallet signs ([Siope Sahayak](#siope-sahayak-the-voice-helper)) |
| Sign-in | Google or email through Pollar (a Pollar-managed Solana wallet), or Phantom, Solflare and Backpack ([Pollar wallets](#sign-in-with-google-pollar-wallets)) |
| Policy | A soulbound Token-2022 NFT with its terms in on-chain metadata ([the policy card](#the-policy-card)) |
| Tests | 72 program tests (LiteSVM) and 133 TypeScript tests, all passing ([tests](#tests)) |
| On chain | Anchor program, tUSDC mint, two pools and two attestors on devnet ([addresses](#devnet-addresses)) |

## Devnet addresses

| What | Address |
| --- | --- |
| Program (Anchor, Rust) | [`Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh`](https://explorer.solana.com/address/Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh?cluster=devnet) |
| tUSDC mint ("Siope test USDC", test token with no value, fixed supply) | [`3FpLMKUBAjQSdHnNDhpwFDy2WqdTRnvr3TFKgKCCDNi7`](https://explorer.solana.com/address/3FpLMKUBAjQSdHnNDhpwFDy2WqdTRnvr3TFKgKCCDNi7?cluster=devnet) |
| Main pool (3-day waiting period, real events only) | [`3Pt1M9soRsAuyuJT5W4kePEJp8p9n2HfhpHBDkz6qDux`](https://explorer.solana.com/address/3Pt1M9soRsAuyuJT5W4kePEJp8p9n2HfhpHBDkz6qDux?cluster=devnet) |
| Demo pool (no waiting period, accepts REPLAY events) | [`DFxGn172hAYjT3J7GUZykEvGcf2BbcaPgMvGKXctHT18`](https://explorer.solana.com/address/DFxGn172hAYjT3J7GUZykEvGcf2BbcaPgMvGKXctHT18?cluster=devnet) |
| Attestor 1 | [`C15YwUcmgZ6A9NU2MFfBtEEHvsxaRKCLgocgHAJBMtwN`](https://explorer.solana.com/address/C15YwUcmgZ6A9NU2MFfBtEEHvsxaRKCLgocgHAJBMtwN?cluster=devnet) |
| Attestor 2 | [`8pwj4ck1SW2tjMWq5rZSwTPsRGhqC6EBZSrda9PgsbNn`](https://explorer.solana.com/address/8pwj4ck1SW2tjMWq5rZSwTPsRGhqC6EBZSrda9PgsbNn?cluster=devnet) |

The same list is in [`deploy/devnet.json`](deploy/devnet.json).

## For judges: 5-minute path

https://github.com/user-attachments/assets/0b5f65d5-12cb-48de-b679-2645ec6829f2

Video: [0:00](https://youtu.be/5iPkFwGZ1lo) the problem · [0:13](https://youtu.be/5iPkFwGZ1lo?t=13) what Siope is · [0:22](https://youtu.be/5iPkFwGZ1lo?t=22) Pollar sign-in and buying cover · [0:48](https://youtu.be/5iPkFwGZ1lo?t=48) how two attestors confirm an order · [0:57](https://youtu.be/5iPkFwGZ1lo?t=57) REPLAY pays 1,500 test USDC · [1:06](https://youtu.be/5iPkFwGZ1lo?t=66) the Hindi voice note · [1:18](https://youtu.be/5iPkFwGZ1lo?t=78) the policy NFT on Solana Explorer, the hash check and Siope Sahayak · [1:55](https://youtu.be/5iPkFwGZ1lo?t=115) district pricing and the pool · [2:25](https://youtu.be/5iPkFwGZ1lo?t=145) how it is built

<p align="center"><a href="https://siope.vercel.app/policy/EVnpA1XZy9J6RaxrybTWNvAko7Sg5HXDhjzPzHKksSuk"><img src="https://siope.vercel.app/api/policy/EVnpA1XZy9J6RaxrybTWNvAko7Sg5HXDhjzPzHKksSuk/image.svg" alt="Siope Policy No. 000001: the policy card for Kapurthala, Punjab, 28 Nov to 5 Dec 2026 at 500 tUSDC a day, with a PAID stamp for 1,500 tUSDC, a seal drawn from the policy address and a QR code to its verify page" width="420"></a></p>

Siope Policy No. 000001 on the live app (28 Nov 2026): 7 days of Kapurthala cover bought for 70 tUSDC ([buy tx](https://explorer.solana.com/tx/3Ba7JMqbVFLjKw4e8iuooHXozLUQs8sCXUjkVUnLJjiChNdcugrELqZxgxNVp4qhcd8vezgejdS9eCKtWGcWCVGB?cluster=devnet)), then paid 1,500 tUSDC after a REPLAY of SFLC.in record 1511 ([payout tx](https://explorer.solana.com/tx/5pJxhDJJRsQ8xVu7cWBYLoBu1axEnpC8EtzvhAWNTgR7XUQEBE8HjVSj1TDZJXxPFxU3GycJu2YDv9h2WQf3utWH?cluster=devnet)). The image is drawn live from the policy's on-chain fields.

1. Open the live demo and press **Sign in with Google (Pollar)**, or connect Phantom, Solflare or Backpack set to devnet (get devnet SOL for fees from the [Solana faucet](https://faucet.solana.com/) if you need it). With Pollar you need no wallet app and no SOL: see [Pollar wallets](#sign-in-with-google-pollar-wallets).
2. On **Try the demo**, press **Get 10,000 tUSDC**. This works once per wallet every 24 hours.
3. Buy cover for **Kapurthala, Punjab**: 7 days at 500 tUSDC a day costs 70 tUSDC. Your wallet now holds a policy NFT you cannot transfer.
4. Under **Simulate a shutdown**, keep the Punjab record and press **Replay this shutdown**. This is SFLC.in record 1511, a real 52-hour shutdown around Phagwara that started on 28 Sep 2026, run again from now. Both attestors sign, and the crank pays you 1,500 tUSDC (3 lost days, the per-shutdown cap). The links go to each transaction on Solana Explorer.
5. Open **evidence** and press **Recompute hash**. Your browser downloads the archived page text and gets the same SHA-256 that is stored in the event account.
6. Open **policy card**: the card shows a PAID stamp, a QR code to its verify page and a seal drawn from the policy address.
7. On the home page, press the voice helper and ask "Kapurthala में सात दिन का कवर कितने का है?" It quotes the premium from the chain and, if you ask it to buy, reads the transaction back to you before your wallet asks you to sign.

The main pool works the same way but has a 3-day waiting period, so nobody can buy cover after a shutdown has started. It also holds the 8 real past events from the tracker, attested by the two workers with their original windows.

## Prize tracks

- **Best App Overall on Solana:** one Anchor program in Rust ([`programs/siope`](programs/siope)) holds the pool, sells cover, counts attestations, pays claims and mints the policy NFT. It is deployed to devnet at `Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh` ([all addresses](#devnet-addresses)), the repo has [setup steps](#run-locally), the [live demo](https://siope.vercel.app) runs against it, and the video is 1:57. Everything that moves value happens on chain, and every client uses the typed `@solana/kit` client generated from the IDL with Codama, plus Token-2022 for the policy NFT.
- **Dev3pack India Local Track:** Indian districts by their official LGD codes, Indian public data (SFLC.in), a Hindi voice helper and Hindi voice notes, hosting in Mumbai, and a problem Indian gig workers report.
- **Best Agentic App on Solana:** AI and Solana each do real work. Siope Sahayak turns a spoken question in Hindi or English into a transaction with confirmation before signing: its server tools read the chain, quote from the district's on-chain rate and build an unsigned `buy_policy` transaction, it reads that transaction back in plain words, and only your wallet signs. The attestors are agents too: each one scrapes the order with Firecrawl, extracts the fields, hashes the evidence and signs `attest_event` with its own key.
- **Best Solana app using Firecrawl:** Firecrawl is the data layer. `map` listed all 935 tracker records, one `batchScrape` pulled every page as markdown, `parse` read the government order PDFs, and the attestor's `scrape` with a JSON schema reads a page live. The markdown is the evidence hashed on chain, and the same pages price every district and draw the heatmap. Usage and credits are in [Firecrawl usage](#firecrawl-usage).
- **Best Solana app built with ElevenLabs:** Siope Sahayak is built on ElevenLabs Agents, which answers in the language of the question (Hindi or English, switched per question by ElevenLabs language detection), with four server tools and one client tool. The payout voice note in Hindi is made with ElevenLabs text to speech and cached by its hash.
- **Best Solana app powered by Pollar:** sign in with Google or email, get a Pollar-managed Solana wallet, pay the premium in a tUSDC transfer whose fee Pollar covers, and receive the soulbound policy NFT and payouts in that wallet. The product idea, the user flow and how Pollar is integrated are in [Pollar wallets](#sign-in-with-google-pollar-wallets).
- **Best DeFi App on Solana:** a risk pool with LP shares, premiums that raise the share value, risk-based pricing per district, an exposure cap, and withdrawals that stop at the liquidity backing open cover.
- **Best Solana app using Supabase:** Sign in with Solana (Web3 auth), Postgres with row level security on every table, and storage buckets for card snapshots, evidence and private voice notes.

## Tools and where they are used

| Tool | How Siope uses it | Where |
| --- | --- | --- |
| <img src="https://github.com/user-attachments/assets/9f182434-e672-46dd-9cdd-2afe6bcc8c7a" alt="solana" height="20"> <img src="https://github.com/user-attachments/assets/73ad22e1-ec98-46fa-a66f-7459a5f97808" alt="anchor" height="20"><br>Solana, Anchor 1.2.1 | The program: pool, LP positions, district rates, policies, events, claim receipts, faucet, issuer | [`programs/siope/src`](programs/siope/src) |
| Token-2022 | Policy NFT mint with NonTransferable, MetadataPointer, TokenMetadata and MintCloseAuthority | [`policy_nft.rs`](programs/siope/src/instructions/policy_nft.rs) |
| `@solana/kit` 8.6, Codama | Typed client generated from the IDL; every transaction in the app, worker and scripts | [`packages/client`](packages/client), [`packages/adapters/src/solana`](packages/adapters/src/solana) |
| Wallet Standard, `@solana/react` | Connect, sign and send from the browser; Sign in with Solana | [`app/src/components`](app/src/components) |
| <img src="https://github.com/user-attachments/assets/3c2a0582-362a-408c-a2df-c20977c2b7d6" alt="firecrawl" height="20"><br>Firecrawl | Site map, batch scrape of every tracker record, order PDF parsing, live attestor reads, the watcher | [`firecrawl.ts`](packages/adapters/src/firecrawl.ts), [`tracker.ts`](packages/adapters/src/tracker.ts) |
| <img src="https://github.com/user-attachments/assets/b5bc62cd-2058-4863-9bc7-dd53f4fa0a34" alt="elevenlabs" height="20"><br>ElevenLabs | Agents (Siope Sahayak: Hindi voice, four server tools and one client tool), text to speech for the payout voice note | [`elevenlabs/agent.ts`](elevenlabs/agent.ts), [`packages/adapters/src/voice.ts`](packages/adapters/src/voice.ts) |
| <img src="https://github.com/user-attachments/assets/05939bbb-6975-4101-bec0-14c893438bb4" alt="pollar" height="20"><br>Pollar (`@pollar/react` 0.12, Server API) | Google and email sign-in with a Pollar-managed Solana wallet, server-side token check, tUSDC premium transfer with Pollar-covered fees, token registration, a webhook endpoint | [`pollar.ts`](packages/adapters/src/pollar.ts), [`lib/client/pollar.tsx`](app/src/lib/client/pollar.tsx), [`issuer.rs`](programs/siope/src/instructions/issuer.rs), [`sponsored.ts`](packages/core/src/flows/sponsored.ts) |
| <img src="https://github.com/user-attachments/assets/e89bb754-4956-4aaf-9c08-f8c2168f7411" alt="supabase" height="20"><br>Supabase | Sign in with Solana (Web3 auth), Postgres with row level security on every table, Storage buckets for card snapshots, evidence and private voice notes, and the master artwork | [`supabase/migrations`](supabase/migrations), [`records.ts`](packages/adapters/src/records.ts), [`store.ts`](packages/adapters/src/store.ts), [`auth.ts`](packages/adapters/src/auth.ts) |
| <img src="https://github.com/user-attachments/assets/4f52038b-9351-4b77-9f97-4444c38d178d" alt="nextjs" height="20"> <img src="https://github.com/user-attachments/assets/2efb4717-127f-4907-8333-82b62b2483fa" alt="vercel" height="20"><br>Next.js 16, Vercel | The app and the API routes the voice agent calls; hosting in the Mumbai region | [`app`](app), [`app/vercel.json`](app/vercel.json) |
| Irys (devnet) | A second, permanent home for the master card artwork; the same SHA-256 is stored on chain | [`packages/adapters/src/art.ts`](packages/adapters/src/art.ts) |
| <img src="https://github.com/user-attachments/assets/024e5be1-cf70-455e-aeca-571a0f4a5162" alt="rust" height="20"> <img src="https://github.com/user-attachments/assets/58067515-06fc-493b-ba4b-2c90ebb73dcb" alt="typescript" height="20"> <img src="https://github.com/user-attachments/assets/3ad1cd84-8924-455c-b9b7-e5f8ec1fcf8d" alt="bun" height="20"><br>Rust, TypeScript, Bun | Rust for the program and its tests; TypeScript on Bun for the app, worker, scripts and tests | [`programs`](programs), [`packages`](packages) |

## How it is built

<p align="center"><img src="https://github.com/user-attachments/assets/29728dee-15ac-4aca-8fbb-84d60bda8015" alt="Siope drawn as a town at dusk: the SFLC.in noticeboard, Firecrawl's reading desk, the ElevenLabs loudspeaker, the Supabase records house, the Next.js market hall, two attestor huts, the Solana stepwell at the centre, the worker's house with Pollar and the Vercel pillar, joined by labelled arrows: order page, markdown and SHA-256, attest_event 2 of 2, buy_policy, payout in tUSDC, voice note, agent tools, rows and voice notes, hosts" width="900"></p>

The town is the system. The SFLC.in tracker is the noticeboard. Firecrawl, at the reading desk, turns the order page into markdown and fields. The two watch huts are the attestors: each hashes the markdown and signs `attest_event` with its own key. The stepwell is the Anchor program: it holds the pool, and when both attestors have signed the same window and hash, the sluice opens and `claim` pays each matching policy. The worker's wallet is a Pollar-managed wallet or Phantom. The Next.js app on Vercel sells cover and serves the API routes that the ElevenLabs voice agent calls, and Supabase keeps the index, the evidence archive and the private voice notes. The chain stays the source of truth.

## The problem

<p align="center"><img src="https://github.com/user-attachments/assets/e984b4bc-0826-4eb6-8af2-7030e6a6bc67" alt="An empty market lane in a small Indian town at dusk: dark shopfronts, upturned stools at a closed tea stall, a blank notice pinned to a wooden board and the signal tower far away" width="900"></p>

India had 65 internet shutdowns in 2025, the second most in the world and the most of any democracy, and 920 since 2016 ([Access Now, KeepItOn 2025](https://www.accessnow.org/internet-shutdowns-2025/)).

A shutdown order cuts a delivery rider or cab driver off from the app that pays them. In Telangana, a survey by the gig and platform workers union found that app workers lost pay during the shutdowns ordered for exams ([Internet Society Pulse](https://pulse.internetsociety.org/blog/internet-shutdown-during-exams-impacts-cabbies-in-telangana-survey)).

Human Rights Watch and the Internet Freedom Foundation counted 7.7 million gig workers in India in 2023, expected to reach 23.5 million by 2030, and spoke to a delivery driver who lived on savings during shutdowns ([HRW](https://www.hrw.org/news/2023/06/13/india-internet-shutdowns-hurt-vulnerable-communities)).

Automatic payouts on a public trigger already work for Indian informal workers. SEWA's parametric heat cover, with ICICI Lombard and Swiss Re, paid more than 46,000 women automatically after the May 2024 heatwaves ([Swiss Re](https://www.swissre.com/our-business/public-sector-solutions/insights/parametric-structure-for-sewa-in-south-east-asia.html), [NPR](https://www.npr.org/sections/goats-and-soda/2025/07/16/g-s1-76948/hot-temperatures-insurance-gig-workers-india)). I could not find any cover that pays for lost connectivity.

## What it does

<p align="center"><img src="https://github.com/user-attachments/assets/56c5f055-8ea5-460a-a7de-c42ef9392ff4" alt="Six cards joined by arrows: a rider buys cover at the stepwell, an order is pinned to the noticeboard, a spyglass reads it, two watch huts stamp the same card, the sluice opens, and a Hindi voice note reaches the rider at home" width="900"></p>

1. **Buy cover.** Pick a district by its LGD code, a day rate and a term. The premium depends on how often that district lost the internet over the last five years: 2% of the cover for most districts, up to about 10% for the worst (see [Risk-based pricing](#risk-based-pricing)). The program refuses the purchase if open cover would pass 80% of the pool's liquidity. Your wallet receives a policy NFT: supply 1, mint authority revoked, and not transferable, because the cover belongs to the worker it protects.
2. **Read the order.** Each attestor scrapes the SFLC.in record with Firecrawl into `{state, district, start, end, order_ref, source_url}`, maps the district name to its LGD code, and hashes the page markdown.
3. **Confirm.** `attest_event` records the window and the evidence hash. The second attestor must sign the identical window and hash, or the program rejects it. At 2 of 2 the event is confirmed.
4. **Pay.** `claim` can be called by anyone. It checks the district, the overlap of the event window with the policy window, the per-event cap and the days left, then pays the NFT holder. A claim receipt account per policy and event makes a second payment impossible.
5. **Tell the worker.** The payout gets a short Hindi voice note: "Kapurthala में इंटरनेट बंद होने की पुष्टि हुई है..." During a mobile data shutdown, ordinary voice calls still work, so a voice message is the channel that reaches the worker. Phone calls through a telephony provider such as Twilio are the next step and are not built.
6. **Wind down.** After the cover window and a grace period, anyone can expire the policy to free its exposure. The holder can then close it, burning the NFT and getting back the rent of the NFT mint, the NFT account and the policy account.

### Measured: the devnet run

**1,500 tUSDC paid to a 70 tUSDC policy, with no claim filed.** On the live app on 28 Nov 2026, Siope Policy No. 000001 on the current demo pool was bought for 70 tUSDC and paid 1,500 tUSDC by a REPLAY of record 1511 ([buy](https://explorer.solana.com/tx/3Ba7JMqbVFLjKw4e8iuooHXozLUQs8sCXUjkVUnLJjiChNdcugrELqZxgxNVp4qhcd8vezgejdS9eCKtWGcWCVGB?cluster=devnet), [payout](https://explorer.solana.com/tx/5pJxhDJJRsQ8xVu7cWBYLoBu1axEnpC8EtzvhAWNTgR7XUQEBE8HjVSj1TDZJXxPFxU3GycJu2YDv9h2WQf3utWH?cluster=devnet), [policy page](https://siope.vercel.app/policy/EVnpA1XZy9J6RaxrybTWNvAko7Sg5HXDhjzPzHKksSuk)). The current main pool holds 8 confirmed past shutdowns from the tracker, attested 2 of 2 with their original windows.

<!-- LIVE_RUN -->
**Checked again on the live app, 28 Nov 2026 at 18:20 IST, with a fresh test wallet.** I drove https://siope.vercel.app in Chrome with a new devnet keypair behind a Wallet Standard test wallet: faucet 10,000 tUSDC ([tx](https://explorer.solana.com/tx/3nBBxFf2XEJGtTMZy1otMuUViXnYjVzU4XtSejaWwgUksqoA95XyPBd72kR22xjrEY1wsBs9hGctTZPCW78JXnaX?cluster=devnet)), 7 days of Kapurthala cover at 500 tUSDC a day for a 70 tUSDC premium, Policy No. 000003 minted as a soulbound NFT ([tx](https://explorer.solana.com/tx/2CZVSA8L6z6xadmmn4DHFNfJKXnNK4ifgbib7dJmpQxd6oWamRcD8BJNjn7jAWp6Hd5K8gbM6Hgv5z5sFBmFy9wE?cluster=devnet)), then a REPLAY of record 1511 read live through Firecrawl, signed by attestor 1 ([tx](https://explorer.solana.com/tx/4d1juxUd5SSGxdxjeLfsigwYL6G43Ja9DFipyEewZKFjDrqr1wUjeXbTiHCgZ3JqykbLdR3jtz6fzA5zsNrrcNtZ?cluster=devnet)) and attestor 2 ([tx](https://explorer.solana.com/tx/27raWhaKqp9KppEfp93w3PhB2A4th1BrRcyCX4BqUsrPN2JButEg8hLEgcXv7sbJ1cs3jtMBVVogosxUkUUMzpvX?cluster=devnet)), paid 1,500 tUSDC ([payout](https://explorer.solana.com/tx/4n9TPUQTrqYnqq9wuDQnnHEPKoGbgAtZraFw2iiMTJBvxxrFJBtpACMQqgiCboQnLqaAhfa4sQN3VckCDKJnExV4?cluster=devnet)) and the card turned PAID ([policy page](https://siope.vercel.app/policy/99wACPHkKE1uGcmHQSeDPdEqwDECJ9LLyRGGoT5qG85o)). The Hindi voice note played from the payout, and Siope Sahayak answered a Hindi quote question (70 tUSDC) and an English "was I paid?" question (1,500 tUSDC for three days).
<!-- /LIVE_RUN -->


### Measured: the dataset

**2,929 of 2,954 district names matched to LGD codes (99.2%).** Firecrawl's `map` found 935 record pages and one `batchScrape` fetched them all on 28 Nov 2026 for 935 credits; the local parser then read each page (see [the shutdown dataset](#the-shutdown-dataset)). 374 records give a full window. The 10 names left over, such as "Jantar Mandir", are listed in [`unmatched.json`](data/sflc/unmatched.json).

### Siope Sahayak, the voice helper

Ask "मेरी पॉलिसी का क्या हाल है?" or "quote 7 days of cover in Muzaffarpur". The agent runs on ElevenLabs Agents. It starts in English, and its language detection switches it to Hindi when you ask in Hindi, so each answer comes in the language of the question. It speaks English with ElevenLabs Flash v2 and switches to Hindi with Turbo v2.5 and a Hindi voice when you ask in Hindi. Its speech recognition handles the spoken question, so there is no separate transcription step. `policy_status` and `district_events` look in both pools, the main pool and the demo pool, through the same query the events page uses. Replayed events come back marked REPLAY, and the agent says so. Each tool returns at most 8 rows. Its tools:

| Tool | Kind | What it does |
| --- | --- | --- |
| `policy_status` | server | Your policies and their status (needs your sign-in) |
| `district_events` | server | Confirmed shutdowns in a district |
| `quote` | server | Premium, maximum payout and cover window |
| `build_buy_tx` | server | An unsigned buy transaction plus a plain summary in Hindi and English |
| `request_wallet_signature` | client | Asks your own wallet to sign, only after you say yes to the summary |

The agent never holds a key and never signs anything. It reads the unsigned transaction back to you before your wallet asks you to sign. The tools are this app's `/api/agent/*` routes. Your session token reaches the agent only as a dynamic variable, so the model cannot make one up, and the tools that touch your data check it. Reads are cached for a few seconds so the tools answer fast. The agent and its tools are defined in [`elevenlabs/agent.ts`](elevenlabs/agent.ts), and `bun run agent:push -- --base-url <app>` creates them or updates them in place.

### Voice notes

When a claim pays, the worker gets a short Hindi voice note made with ElevenLabs text to speech. Each distinct sentence is generated once and cached by its SHA-256, so the same message is never paid for twice. Notes sit in a private bucket and play through signed links that expire after an hour. The signed-in wallet lists its own notes at `/api/me/voice-notes`.

### Sign-in and off-chain data

Sign-in is Sign in with Solana: your wallet signs a plain message (no transaction) and Supabase issues the session. The wallet address travels inside the session token, and a Postgres function reads it for the row level security rules.

The off-chain rows live in Supabase Postgres ([migration](supabase/migrations)), with row level security on every table:

| Who | Can read | Can write |
| --- | --- | --- |
| Anyone | The SFLC shutdown dataset, the evidence archive (the exact page text each attestor hashed, so you can hash it again yourself), policy card snapshots, the policy index | Nothing |
| A signed-in wallet | The above, plus its own claims and voice notes | Nothing |
| The server | Everything | Everything |

Storage buckets: `policy-cards` (public: card snapshots and the master art), `evidence` (public) and `voice-notes` (private, signed links). The chain stays the source of truth; these tables are an index and an archive. If an index write fails after a payout, the app logs it and still returns the payout, because the money has already moved on chain.

### Sign in with Google: Pollar wallets

Most gig workers I have in mind have a phone and a Google account, not a Solana wallet app. With [Pollar](https://pollar.xyz) a worker signs in with Google or an email code and gets a Pollar-managed Solana wallet. From there they can buy cover, hold the soulbound policy NFT and get paid, without installing a wallet or buying SOL.

What the worker does:

1. Press **Sign in with Google (Pollar)** (an email code works too). Pollar creates the Solana wallet at sign-in.
2. On **Faucet**, press **Get 10,000 tUSDC**. My server sends it, once per Pollar account and wallet every 24 hours.
3. Pick a district and press **Pay the premium with Pollar**. The server quotes the premium from the chain, and Pollar shows the tUSDC payment to Siope and waits for a yes before it signs.
4. The server checks that payment on chain, and the issuer key calls `buy_policy_for`. The policy and its soulbound NFT land in the worker's Pollar wallet, and claims pay that wallet like any other.

After you buy, the app waits for devnet to confirm the transaction, then opens your policy card. With Pollar it shows each step: quote, your approval, then Siope issuing the policy.

**Checked with a real sign-in on the live app, 28 Nov 2026 at 19:47 IST.** I signed in on https://siope.vercel.app with my own Google account through Pollar and got the Pollar wallet `DibwASUht5amuLyxWu3sh57yiKTVDSJrDLeDcnF9sMHZ`. I asked the faucet for 10,000 tUSDC ([tx](https://explorer.solana.com/tx/2XsgB2FR9qiceVQjXXGJFwP3xUAaYT8t8HdH2xiQDHVEtcr84B8a3a883R3QN1W5LAimScbG8u2g4CAwmeaCX1fi?cluster=devnet)), then pressed **Pay the premium with Pollar** for 7 days of Kapurthala cover at 500 tUSDC a day. Pollar showed its own confirm screen for the 70 tUSDC payment and I clicked Confirm ([premium transfer](https://explorer.solana.com/tx/3bKyULe1QjKnMbCcY7MVuj5edBvokGmtYjTmiLyUPDfFEeHR8CBfjnR35qdLwpvv19obKmQDaLVJDG6kg14DrYDj?cluster=devnet)). The issuer then called `buy_policy_for` ([tx](https://explorer.solana.com/tx/4VyAwpQCvHY6ZfWnrLKMVYpuDeCgeRZY3NDZB41fQyQc33JWQDHZY6gNJ78JNE1Yy1eyfgj1kvaPrnXx5zuAzJiV?cluster=devnet)), and Siope Policy No. 000004 landed in the Pollar wallet as a soulbound Token-2022 NFT ([policy page](https://siope.vercel.app/policy/BxidCiaQfM5qnL5mceop2JowXWG9JjLqkNWLexBESMcA)).

How it is built:

- **Sign-in.** `@pollar/react` 0.12 gives the login modal and the payment confirmation. The browser forwards its Pollar access token to `/api/auth/pollar`. The server confirms it with Pollar's `POST /v3/tokens/verify` and the app's secret key, finds the user's Solana wallet, and issues the same session cookie a wallet sign-in gets, so the voice helper and the Supabase rows see the same wallet.
- **Why an issuer.** On Solana a Pollar-managed wallet signs only Pollar's own transaction shapes (SOL and SPL transfers through `sendPayment`), not calls to my program. So the worker makes a plain tUSDC transfer, and the program has a second way to buy: `buy_policy_for`, signed by an issuer key the pool authority names with `set_issuer`. It runs the same checks as `buy_policy` (district rate, exposure cap, waiting period), takes the premium from the issuer's escrow account and mints the NFT to the worker's wallet. A `PremiumReceipt` account keyed by the SHA-256 of the payment's transaction signature means one payment buys one policy, and the program refuses a paid amount that is not the premium. Claims already paid whoever holds the NFT, so payouts did not change. The Phantom and Solflare path is untouched.
- **Fees.** Pollar covers the network fees for Pollar wallets (charged to the app's Pollar credits), including the premium transfer once tUSDC is listed under Tokens with sponsored transfers on (`bun run pollar:token`). The program call and the faucet send are paid by Siope's own issuer and faucet keys.
- **Retries.** Each purchase is an order with the premium fixed before the worker pays. Settling it again returns the same policy; the on-chain receipt decides.
- **Files.** Client: [`app/src/lib/client/pollar.tsx`](app/src/lib/client/pollar.tsx) (provider), [`app/src/components/PollarSignIn.tsx`](app/src/components/PollarSignIn.tsx), [`app/src/lib/client/pollar-cover.ts`](app/src/lib/client/pollar-cover.ts) (premium payment). Server: [`app/src/app/api/auth/pollar`](app/src/app/api/auth/pollar), [`app/src/app/api/pollar`](app/src/app/api/pollar) (orders, faucet, webhook), [`app/src/lib/server/pollar.ts`](app/src/lib/server/pollar.ts), [`packages/adapters/src/pollar.ts`](packages/adapters/src/pollar.ts) (token check), [`packages/core/src/flows/sponsored.ts`](packages/core/src/flows/sponsored.ts) (order settlement). Program: [`issuer.rs`](programs/siope/src/instructions/issuer.rs), [`refund.rs`](programs/siope/src/instructions/refund.rs), tests in [`programs/siope/tests/issuer.rs`](programs/siope/tests/issuer.rs). Data: [`supabase/migrations/20261128160000_pollar.sql`](supabase/migrations/20261128160000_pollar.sql). Setup: [`scripts/pollar-token.ts`](scripts/pollar-token.ts).
- **Webhooks.** `/api/pollar/webhook` checks `X-Pollar-Signature` (HMAC-SHA256 of the raw body), drops repeated deliveries and settles the payer's open order through the same path. Pollar lists webhooks as upcoming, so the endpoint stays off until a webhook secret is set, and nothing depends on it.

Pollar limits:

- Pollar's local cash-out rails today cover Bolivia, Brazil and Argentina. Siope does not offer cash-out to rupees, and tUSDC is a devnet test token with no value.
- The issuer is a trusted key: a worker pays first and the issuer then buys the policy. If the program refuses an order after payment (say the pool hit its exposure cap in between, or the amount is wrong), the issuer sends the payment back with `refund_premium`. The same receipt account guards both paths, so a payment buys one policy or is refunded once, never both.
- The voice helper's buy tool builds a transaction for a wallet that signs it. For a Pollar wallet it can quote and read policies, but buying goes through the cover page.

### Where the artwork lives

The master card artwork can be stored in two places, picked with `ART_STORE`:

- `supabase` (default): the `policy-cards` bucket under `master/`.
- `irys`: a permanent upload on Irys devnet.

Either way, `bun run art:upload` hashes the file and writes the SHA-256 to both pools with `set_display`. Every new policy NFT carries that hash, so anyone can fetch the art and check it against the chain. The current pools record the final art, [`app/public/nft/art.webp`](app/public/nft/art.webp) (2048 x 2048), stored in Supabase Storage. The Irys copy holds the placeholder art the previous pools recorded.

### The policy card

<p align="center"><img src="https://github.com/user-attachments/assets/a888c07e-3372-47bc-b9b1-e7e45eb8de04" alt="Policy No. 000001, Kapurthala, Punjab: cover 28 Nov to 5 Dec 2026 at 500 tUSDC a day, stamped PAID 3,500 tUSDC, with a QR code to the policy page" width="420"></p>

The NFT's terms live on chain in Token-2022 metadata fields: serial, district and state LGD codes, cover window, day rate, policy address, artwork hash and "devnet, test USDC, no value". The `uri` points to a metadata JSON served by the app, and its image is a card drawn from those fields: the artwork as the hero, and, on a quiet band over the calm bottom quarter of the art, the district, window and day rate, the serial number, a status stamp (ACTIVE, PAID with amount and date, or EXPIRED), a seal drawn from the policy address so no two cards look alike, and a QR code to the verify page. The card embeds a 1024-pixel copy of the art ([`card-art.jpg`](app/public/nft/card-art.jpg)) so the PNG snapshots render it too. On each status change the app stores an SVG and PNG snapshot. The on-chain fields are the source of truth; the image is a view of them. The master artwork is my own; its SHA-256 is stored in each pool and in every NFT, and the policy page can check it.

Card image URLs carry the card's version (`?v=active`, `?v=paid-3`), so the CDN can keep each picture for good and a payout shows on the next page load. The policy page is rendered on every request, and `metadata.json` is cached for at most a second.

## The shutdown dataset

`bun run sflc crawl` asks Firecrawl to `map` internetshutdowns.in, keeps the 935 record pages under `/india-shutdowns/`, and batch scrapes them once as markdown with at most 4 pages in flight. Each page lands in `data/sflc/raw/<id>.md` as soon as its batch returns, so a rerun only fetches what is missing. `bun run sflc build` then parses every page locally with the same pure parser the tests use ([`sflc.ts`](packages/core/src/model/sflc.ts)): state, districts, window start and end, nature, network, status and the order PDF link.

The output is [`data/sflc/shutdowns.json`](data/sflc/shutdowns.json): one row per record, each district with its LGD code, and the SHA-256 of the exact markdown it came from. Old spellings and renamed districts go through an alias table (Gurgaon to Gurugram, Allahabad to Prayagraj, Karimganj to Sribhumi). 2,929 of 2,954 district names match; the 10 left, such as "Jantar Mandir" (a street) or "Kashmir" (a region), are listed in [`unmatched.json`](data/sflc/unmatched.json). Only 374 records give a full window; for the rest I use the published date and the stated duration, or one day, so the counts are a floor. The raw markdown is committed compressed (`data/sflc/raw.json.gz`), and `bun run sflc unpack` restores the cache without spending credits.

`bun run sflc orders 45` reads the government orders: it downloads each PDF from the tracker, hashes the bytes, and sends those same bytes to Firecrawl `parse` (first 2 pages) for the order number, issuing authority, date and stated window. A field is kept only if its text appears in the PDF itself, so an extracted value the document does not contain is dropped. Many "order PDFs" on the tracker are news clippings; the parse labels most of them, and the event page says to check every field against the PDF. 45 orders are read, demo districts first, then the newest.

`bun run watch` checks the tracker's listing page for new records, scrapes only those with markdown plus JSON, caches a record only when the JSON and the local parse agree, and rebuilds the dataset. Nothing schedules it; `--every 60` keeps it running.

## Risk-based pricing

<p align="center"><img src="https://github.com/user-attachments/assets/284bd13b-4e78-4ffa-aead-709237290d5d" alt="The stepwell at dusk, the shared pool that pays every policy in a district" width="100%"></p>

For each LGD district, I take every recorded shutdown in the five years before the dataset date, merge overlapping windows, and count the days they touch (a started day counts, like a payout). That gives shutdown days per year. The premium is that chance of losing a covered day, with a margin, kept between a floor and a cap:

```
premium_bps = clamp(round(10,000 x 1.5 x days_per_year / 365), 200, 2,000)
premium     = daily_cover x days x premium_bps / 10,000
```

The floor equals the pools' default rate, so a district with no history pays 2%. With today's data 21 districts sit above the floor; Churachandpur, Manipur, at 25.4 days a year, pays 10.44%. The rule is one pure function ([`risk.ts`](packages/core/src/model/risk.ts)) used by the cover page, the voice agent's `quote` tool and `bun run risk:push`, which writes each district's rate to the program.

On chain, a `DistrictRisk` account per pool and district holds `premium_bps`. Only the pool authority can set it (`set_district_risk`), and `buy_policy` charges it when it exists, else the pool default. The account is checked by its seeds, so a buyer cannot pass a cheaper district's rate. The upgraded program is on devnet, and `risk:push` wrote 225 district rates to each current pool (225 `DistrictRisk` accounts per pool on chain); a district without an account pays the 2% pool default, which equals the floor.

## The heatmap

The landing page shows India by district, shaded by shutdown days per year in five steps of one red. Hover a district for its count, last shutdown and premium; a table under the map has the same numbers for keyboards and screen readers. The outlines are the LGD district boundaries, simplified with mapshaper to a 212 KB TopoJSON ([`scripts/geo.ts`](scripts/geo.ts)). The server projects them once with d3-geo and the browser loads them after the page (77 KB gzipped), so the page itself stays at 16 KB gzipped and ships no map library.

## Firecrawl usage

| Call | What for | Credits |
| --- | --- | --- |
| `scrape` (markdown), record 1509 | Key check; live markdown parses to the same record as the saved page | 1 |
| `map` + `batchScrape` (markdown), 935 records | The whole tracker, once | 935 |
| `parse` (markdown + JSON), 1 order PDF | Cost check before the order run | 6 |
| `parse` (markdown + JSON), 45 order PDFs | Order number, authority, date, stated window | 262 |
| `scrape` (links), listing page, twice | Two watcher passes: 10 newest records, none new | 2 |
| **Total, 28 Nov** | | **1206** |
| `scrape` (markdown + JSON) per attestation | Live evidence read by each attestor | about 5 each |
| `scrape` listing + JSON for new records | The watcher, per pass | 1 + about 5 per new record |

## Why it cannot fail silently

- A payout creates a claim receipt account for that policy and event with `init`, so a second claim fails when the account is created. No code path pays twice.
- An event counts only when both attestor keys have signed the identical window and evidence hash. If the second attestor signs a different hash, the program rejects it.
- Only a pool created as a demo pool accepts a REPLAY event, and only a demo pool may skip the waiting period.
- The page text each attestor hashed is archived, so anyone can hash it again and compare it with the event account.
- If a Supabase index write fails after a payout, the app logs it and still returns the payout, because the money has already moved on chain.

### Check it yourself

- **Evidence:** on any event page, press **Recompute hash**, or download its **Raw snapshot text** and run `shasum -a 256` on it, then compare with the event account's `evidence_hash`. A live attest stores the exact page text Firecrawl returned under its hash before either attestor signs, because the tracker page itself changes later.
- **Artwork:** `curl -s https://jlketuiivqwnumwwoilo.supabase.co/storage/v1/object/public/policy-cards/master/art.webp | shasum -a 256` gives `fd078660e001c67c862370fafb6c9116c349af7d5146629249b32e110ef7e463`, the hash stored in both pools and in every new policy NFT.
- **Privacy:** with a signed-in wallet, `/api/me/voice-notes` returns only that wallet's notes. Another wallet gets none, because row level security picks the rows.
- **Program rules:** `cargo test -p siope` runs every rule and attack against the built program in LiteSVM.
- **Deployed bytes:** `solana program dump Ge8KHeQoEpL2AKqrJbGP61ehVGEFjXstTuFSHrQL5eYh dep.so --url devnet` and `anchor build`, then compare `shasum -a 256 dep.so target/deploy/siope.so`. Addresses are in [Devnet addresses](#devnet-addresses).

## What it checks and what it does not

What it does not check: whether the order was lawful, whether a worker really lost work that day, or a shutdown with no end date (see [Limits](#limits)). What the program refuses, each line is a test in [`programs/siope/tests/attacks.rs`](programs/siope/tests/attacks.rs):

- a second claim for the same policy and event
- a claim with an event from another district, or from another pool
- an event that ended before the cover started (the waiting period) or started after it ended
- an attestation from a key that is not one of the pool's two attestors
- one attestor signing twice, or the second attestor signing a different window or hash
- a REPLAY event in a pool that is not a demo pool
- an LP withdrawal that would leave open cover unbacked
- cover beyond the exposure cap
- a claim sent to anyone other than the policy holder, or by a holder whose NFT is gone
- a transfer of the policy NFT (Token-2022 refuses it)
- a stranger closing someone's policy, or anyone but the pool authority changing the display settings

## Project layout

| Path | What is in it |
| --- | --- |
| `programs/siope` | Anchor program. `rules.rs` holds the pure cover arithmetic; `instructions/` handle accounts and transfers |
| `packages/core` | Cover math, tracker parsing, voice and transaction text, the card renderer, and the flows (attest, pay, assistant tools) written against interfaces |
| `packages/adapters` | Solana RPC reader and writer, the issuer, Firecrawl and saved-page trackers, ElevenLabs, Supabase and local storage, Irys, sign-in (wallet and Pollar) |
| `packages/client` | Codama client generated from the IDL |
| `worker` | Attestor worker: one key per process, one process per host |
| `app` | Next.js 16 app and the API routes the voice agent calls |
| `elevenlabs` | Agent definition: prompt, tools, voice settings |
| `supabase` | Postgres migration: tables, row level security rules and the session wallet function |
| `scripts` | Devnet setup, art upload, end-to-end runs, agent push, Supabase setup and data load, live checks |
| `fixtures/sflc` | Tracker pages saved on 27 Nov 2026, the snapshot text attestors hash, and real Firecrawl markdown for the parser tests |
| `data/sflc` | The Firecrawl dataset: record URLs, normalised shutdowns, district risk, order fields, raw markdown (compressed) |
| `data/geo`, `data/lgd` | Simplified district outlines and the LGD district and state lists |

## Run locally

You need [Bun](https://bun.sh), Rust with the Solana CLI and Anchor 1.2.1 (via `avm`).

```sh
bun install
anchor build                      # builds the program and the IDL
bun run client:generate           # regenerates the typed client
bun run setup:devnet              # idempotent: attestors, tUSDC, both pools, liquidity
bun run e2e:devnet                # faucet, buy, replay, two attests, payout
bun run dev                       # app on http://localhost:3000
bun run sflc unpack               # restore the raw tracker pages (no credits)
bun run sflc build                # rebuild shutdowns.json and risk.json from them
bun run risk:push --dry           # print each district's premium_bps (drop --dry to write them on chain)
bun run program:upgrade --dry-run # upgrade the program in place, write district rates, name the issuer (drop --dry-run to send)
bun run pollar:token --dry-run    # list tUSDC in the Pollar app with sponsored transfers (--disable undoes it)
SUPABASE_ACCESS_TOKEN=... bun run db setup   # apply the migration, keep Solana sign-in on, add redirect URLs
bun run db load                   # SFLC rows, evidence archive, policy index from both pools
bun run live:check voice          # voice note: synthesise, store privately, read back by signed link
bun run live:check auth           # sign in with Solana, own rows readable, other wallet denied
```

Keys live in the gitignored `.keys/` folder. Optional environment: `FIRECRAWL_API_KEY`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `NEXT_PUBLIC_ELEVENLABS_AGENT_ID`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `SESSION_SECRET`, `APP_URL`, `ART_STORE` (`irys` or `supabase`), `NEXT_PUBLIC_POLLAR_KEY` (inlined at build) and `POLLAR_SECRET_KEY` for Pollar sign-in, `POLLAR_WEBHOOK_SECRET`, `ISSUER_KEYPAIR` (locally `.keys/issuer.json`). Pollar only answers origins listed in its dashboard, so run the app on http://localhost:3000 for Pollar sign-in. Each feature shows a clear "add the key" state when its key is missing. Run attestors on separate hosts with `bun run worker/src/main.ts --attestor 1` and `--attestor 2`.

## Deploy

The app runs on Vercel at https://siope.vercel.app, deployed from `app/` (functions in `bom1`, Mumbai; settings in [`app/vercel.json`](app/vercel.json)). The program is on devnet; `bun run program:upgrade --dry-run` checks the build, the upgrade authority and the SOL before an upgrade. The voice agent is pointed at the deployed app with `bun run agent:push -- --base-url <app>`.

## Tests

```sh
cargo test -p siope     # 72 tests: pure rules plus every instruction and attack in LiteSVM
bun run test            # 133 tests: core, adapters (HTTP mocked), agent push and language, cache headers, contrast
bun run typecheck
bun run --cwd app lint
```

## Limits

- Devnet only, paid in tUSDC, a test token with no value. This is a prototype of the trigger and payout layer a licensed insurer could run. In India only IRDAI-licensed insurers can sell cover. A real launch would partner with one and pay out in rupees, with Solana as the tamper-evident record of triggers and payouts.
- Two attestor keys run by one person for the demo. A real pool needs independent operators.
- Events settle on the window the order states. An ongoing shutdown with no end date is not handled.
- District risk undercounts long shutdowns the tracker lists without an end (Manipur in 2023 is the big one), so the worst districts are priced low rather than high.
- The demo pool has no waiting period and accepts REPLAY events, which reuse a real record's duration and evidence with the window moved to now. The main pool accepts neither.
- Workers without a wallet app sign in with Google or email through Pollar. Phone-number login is not offered by Pollar today.
- Pollar's local cash-out rails today cover Bolivia, Brazil and Argentina. Siope does not offer cash-out to rupees.
- Each policy costs about 0.0077 devnet SOL of rent (NFT mint 0.0047, NFT account 0.0015, policy account 0.0014), returned when the holder closes it. A real launch would use compressed NFTs (Metaplex Bubblegum) at a fraction of a cent each.
- `bun run e2e:local` on Surfpool 1.0.1 cannot execute this program (its loader rejects the build that devnet runs), so the local run stops at program load; time travel is tested in LiteSVM.

## Data and attribution

Data: [SFLC.in Internet Shutdowns Tracker](https://internetshutdowns.in/), licensed CC BY-NC-SA 4.0. Siope is a non-commercial prototype. District codes come from the Local Government Directory, via the [open LGD dump](https://github.com/ramSeraph/opendata) of 27 Nov 2026. District boundaries on the heatmap: LGD/Bharatmaps layer from [ramSeraph/indian_admin_boundaries](https://github.com/ramSeraph/indian_admin_boundaries), CC0 1.0, collated by the [Datameet](https://datameet.org/) community; simplified and indicative only.

## What's next

- Next: a phone line, because calls keep working when data is cut. I plan to add it through a telephony provider such as Twilio, so the payout also reaches a worker with no smartphone.
- Independent attestor operators instead of two keys run by me.
- Compressed policy NFTs (Metaplex Bubblegum) at a fraction of a cent each.
- A licensed insurer as partner, paying out in rupees, with Solana as the record of triggers and payouts.

## Built during the event

I wrote all the code here during the hackathon, starting 27 Nov 2026. Open-source libraries are used as listed in the lockfiles.

## License

MIT. See [LICENSE](LICENSE).
