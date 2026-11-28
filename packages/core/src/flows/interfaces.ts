// What the flows need from the outside world (chain, tracker, voice, storage). Adapters implement these.
import type { TokenTransfer } from "../model/sponsored";
import type { ShutdownRecord } from "../model/tracker";

export type TrackerReading = {
  record: ShutdownRecord;
  /** Exact text the attestor read; its sha256 is the on-chain evidence. */
  snapshot: string;
  via: "firecrawl" | "fixture";
};

export interface TrackerSource {
  read(trackerId: string): Promise<TrackerReading>;
}

export type EventReport = {
  districtCode: number;
  startTs: number;
  endTs: number;
  evidenceHash: Uint8Array;
  sourceUrlHash: Uint8Array;
  replay: boolean;
};

export type PolicyView = {
  address: string;
  pool: string;
  holder: string;
  serial: number;
  districtCode: number;
  stateCode: number;
  dailyCover: bigint;
  days: number;
  paidDays: number;
  startTs: number;
  endTs: number;
  status: "active" | "expired";
};

export type EventView = {
  address: string;
  districtCode: number;
  startTs: number;
  endTs: number;
  evidenceHash: string;
  replay: boolean;
  confirmed: boolean;
  attestations: number;
};

export interface CoverReader {
  policiesInDistrict(districtCode: number): Promise<PolicyView[]>;
  policiesOf(holder: string): Promise<PolicyView[]>;
  events(): Promise<EventView[]>;
  hasReceipt(policy: string, event: string): Promise<boolean>;
}

export interface CoverWriter {
  /** Signs with attestor `index` (0 or 1). Returns the event address and signature. */
  attest(index: number, report: EventReport): Promise<{ event: string; signature: string }>;
  claim(policy: PolicyView, event: string): Promise<string>;
}

export interface VoiceSynth {
  /** MP3 bytes of `text` spoken in Hindi. */
  speak(text: string): Promise<Uint8Array>;
}

export interface BlobStore {
  /** Stores bytes at `path`; returns a URL to read it (public, or signed and short-lived for a private bucket). */
  put(path: string, bytes: Uint8Array, contentType: string): Promise<string>;
  has(path: string): Promise<boolean>;
  /** Read URL for a stored path, same rules as `put`. */
  url(path: string): Promise<string>;
}

export interface Log {
  info(msg: string, data?: Record<string, unknown>): void;
}

export type BuyRequest = { holder: string; districtCode: number; stateCode: number; days: number; dailyCover: bigint };

export interface TxBuilder {
  /** Unsigned buy_policy transaction (base64 wire format) for the holder to sign in their wallet. */
  buyPolicy(req: BuyRequest): Promise<{ transaction: string; policy: string }>;
}

export type ScrapedPage = { url: string; markdown: string };

/** Bulk reads of the tracker site: list record pages, scrape many as markdown, extract one as JSON. */
export interface TrackerCrawler {
  /** Every record page URL the site lists (site map). */
  recordUrls(): Promise<string[]>;
  /** Record page URLs on the tracker's listing page, newest first. */
  latestUrls(): Promise<string[]>;
  scrape(urls: string[]): Promise<ScrapedPage[]>;
  /** Markdown plus a structured extraction of one record page. */
  extract(url: string): Promise<ScrapedPage & { json: unknown }>;
}

/** Reads a document (a government order PDF) into markdown and structured fields. */
export interface DocumentReader {
  read(bytes: Uint8Array, filename: string): Promise<{ markdown: string; json: unknown }>;
}

/** Text by key, kept between runs so nothing is fetched or paid for twice. */
export interface TextCache {
  get(key: string): Promise<string | null>;
  put(key: string, text: string): Promise<void>;
  keys(): Promise<string[]>;
}

export interface TransferReader {
  /** The confirmed transaction's token balances, or null while it is not confirmed (or unknown). */
  tokenTransfer(signature: string): Promise<TokenTransfer | null>;
}

export type IssueOrder = BuyRequest & { reference: Uint8Array; paid: bigint };

/** What the chain recorded for a payment reference: the policy it bought, or that it was refunded. */
export type PaymentReceipt = { holder: string; policy: string | null; refunded: boolean };

export type IssueOutcome = { state: "issued"; policy: string; signature: string } | { state: "refused"; reason: string };

export type PremiumRefund = { holder: string; reference: Uint8Array; amount: bigint };

/** The pool's issuer key: buys cover for a wallet that paid it the premium (`buy_policy_for`). */
export interface CoverIssuer {
  readonly address: string;
  readonly mint: string;
  /** Premium the program will charge, from the pool's terms and the district's rate on chain. */
  premium(districtCode: number, days: number, dailyCover: bigint): Promise<bigint>;
  receipt(reference: Uint8Array): Promise<PaymentReceipt | null>;
  /** "refused" when the program turns the order down (pool full, bad terms); throws on anything else. */
  buyFor(order: IssueOrder): Promise<IssueOutcome>;
  /** Sends a payment back from the issuer's escrow (`refund_premium`); the chain allows one per reference. */
  refund(r: PremiumRefund): Promise<string>;
}

/** Server-signed test-token sends for wallets that cannot sign the on-chain faucet. */
export interface FaucetSender {
  send(to: string): Promise<string>;
}

/** One faucet send per user and per wallet in a window; `release` gives the slot back after a failed send. */
export interface FaucetLimiter {
  take(userId: string, wallet: string): Promise<boolean>;
  release(userId: string, wallet: string): Promise<void>;
}

/** A quoted purchase for a Pollar wallet: the premium is fixed before the worker pays it. */
export type CoverOrder = BuyRequest & {
  id: string;
  pool: string;
  premium: bigint;
  signature?: string;
  policy?: string;
  /** Set when the payment went back to the worker; `signature` is the refund transaction. */
  refund?: OrderRefund;
};

export type OrderRefund = { reason: string; signature?: string };

export interface OrderStore {
  create(o: CoverOrder): Promise<void>;
  get(id: string): Promise<CoverOrder | null>;
  /** The holder's newest order that has no payment yet (webhook path). */
  latestOpen(holder: string): Promise<CoverOrder | null>;
  settle(id: string, signature: string, policy: string): Promise<void>;
  /** Marks the order paid by `signature` and refunded, with the reason the cover was refused. */
  refunded(id: string, signature: string, refund: OrderRefund): Promise<void>;
}

/** Remembers webhook deliveries; false when this id was already handled. */
export interface EventLog {
  firstSeen(id: string): Promise<boolean>;
}
