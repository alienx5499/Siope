// Quote cover for a Pollar wallet: the premium comes from the chain (pool terms and district rate) and is
// fixed in an order before the worker pays it.
import { districtByCode } from "@siope/core/model/districts";
import { toMicro } from "@siope/core/model/money";
import { pollar, pollarSession, signInFirst } from "@/lib/server/pollar";

type Body = { pool?: string; districtCode?: number; days?: number; daily?: number };

export async function POST(req: Request) {
  const s = await pollarSession();
  if (!s) return signInFirst();
  const b = (await req.json().catch(() => ({}))) as Body;
  const district = districtByCode(Number(b.districtCode));
  const days = Number(b.days);
  const daily = Number(b.daily);
  const p = await pollar();
  const valid = district && Number.isInteger(days) && days >= 1 && days <= 365 && Number.isInteger(daily) && daily >= 1 && p.hasPool(b.pool ?? "");
  if (!valid) return Response.json({ error: "Pick a pool, a district, 1 to 365 days and a whole tUSDC day rate." }, { status: 400 });
  const issuer = p.issuerFor(b.pool!);
  const dailyCover = toMicro(daily);
  const premium = await issuer.premium(district.lgd, days, dailyCover);
  const id = crypto.randomUUID();
  await p.orders.create({ id, pool: b.pool!, holder: s.wallet, districtCode: district.lgd, stateCode: district.stateLgd, days, dailyCover, premium });
  return Response.json({ id, premium: premium.toString(), destination: issuer.address, mint: issuer.mint });
}
