import { buildBuyTx } from "@siope/core/flows/assistant";
import { tool } from "@/lib/server/assistant";

export const POST = tool(
  (b, d) => buildBuyTx(d, { wallet: String(b.wallet), district: b.district as string | number, days: Number(b.days), dailyCover: Number(b.daily_cover) }),
  true,
);
