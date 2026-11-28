import { notFound } from "next/navigation";
import { districtByCode } from "@siope/core/model/districts";
import { formatTusdc } from "@siope/core/model/money";
import { istDate } from "@siope/core/model/card/format";
import { cardState, findPolicy } from "@/lib/server/views";
import { cardUrl } from "@/lib/server/policy-route";
import { DEP } from "@/lib/server/deps";
import { ArtCheck } from "@/components/ArtCheck";

// Rendered per request: the status and the card URL must change the moment a payout or the window end lands.
export const dynamic = "force-dynamic";

export default async function PolicyPage({ params }: { params: Promise<{ address: string }> }) {
  const { address } = await params;
  const found = await findPolicy(address);
  if (!found) notFound();
  const p = found.policy;
  const d = districtByCode(p.districtCode);
  const card = cardState(p);
  return (
    <section className="wrap section grid2">
      <figure className="plate">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="card-img" src={cardUrl(address, card.version)} alt={`Policy card No. ${p.serial} for ${d?.name ?? p.districtCode}`} width={1024} height={1024} />
      </figure>
      <div className="page-head">
        <div className="kicker">Policy No. {String(p.serial).padStart(6, "0")} · {found.pool} pool</div>
        <h1>{d?.name ?? p.districtCode}</h1>
        <dl>
          <div className="stat"><dt>State</dt><dd>{d?.state}</dd></div>
          <div className="stat"><dt>Cover window</dt><dd>{istDate(p.startTs)} to {istDate(p.endTs)}</dd></div>
          <div className="stat"><dt>Day rate</dt><dd>{formatTusdc(p.dailyCover)} tUSDC</dd></div>
          <div className="stat"><dt>Days paid</dt><dd>{p.paidDays} of {p.days}</dd></div>
          <div className="stat"><dt>Status</dt><dd>{card.status}</dd></div>
          <div className="stat"><dt>Holder</dt><dd className="mono">{p.holder}</dd></div>
        </dl>
        <p className="note">
          The card is a soulbound Token-2022 NFT (NonTransferable). Its on-chain metadata fields are the source of truth; this image is a view of them.
        </p>
        <p>
          <a href={`https://explorer.solana.com/address/${address}?cluster=devnet`}>Policy account on Solana Explorer</a> ·{" "}
          <a href={`/api/policy/${address}/metadata.json`}>metadata.json</a>
        </p>
        {DEP.artSha256 && <ArtCheck artUrl={DEP.artUrl ?? "/nft/placeholder.svg"} expected={DEP.artSha256} />}
      </div>
    </section>
  );
}
