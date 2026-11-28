// Off-chain metadata JSON for wallets. The on-chain Token-2022 metadata fields stay the source of truth.
import { districtByCode } from "@siope/core/model/districts";
import { formatTusdc } from "@siope/core/model/money";
import { istDate } from "@siope/core/model/card/format";
import { APP_URL, cardState } from "@/lib/server/views";
import { cardUrl, policyRoute } from "@/lib/server/policy-route";
import { DEP } from "@/lib/server/deps";
import { storedSnapshot } from "@/lib/server/cards";
import { CACHE_CURRENT } from "@/lib/server/cache";

export const GET = policyRoute(async (found) => {
  const { address } = found;
  const p = found.policy;
  const d = districtByCode(p.districtCode);
  const { status, version } = cardState(p);
  const live = `${APP_URL}${cardUrl(address, version)}`;
  const image = (await storedSnapshot(address, version)) ?? live;
  return Response.json(
    {
      name: `Siope Policy No. ${String(p.serial).padStart(6, "0")}`,
      symbol: "SIOPE",
      description:
        "Soulbound cover card from a devnet prototype of a mutual cover pool. Pays test USDC (no value) when a published order shuts down mobile internet in the district.",
      image,
      external_url: `${APP_URL}/policy/${address}`,
      attributes: [
        { trait_type: "District", value: d?.name ?? String(p.districtCode) },
        { trait_type: "State", value: d?.state ?? "" },
        { trait_type: "Window", value: `${istDate(p.startTs)} to ${istDate(p.endTs)}` },
        { trait_type: "Daily cover (tUSDC)", value: formatTusdc(p.dailyCover) },
        { trait_type: "Serial", value: p.serial },
        { trait_type: "Status", value: status },
      ],
      properties: {
        files: [
          { uri: image, type: image === live ? "image/svg+xml" : "image/png" },
          { uri: DEP.artUrl ?? `${APP_URL}/nft/placeholder.svg`, type: DEP.artType ?? "image/svg+xml", role: "master_art" },
        ],
        art_sha256: DEP.artSha256 ?? null,
        pool: found.pool,
      },
    },
    { headers: { "cache-control": CACHE_CURRENT } },
  );
});
