import { quoteCover } from "@siope/core/flows/assistant";
import { tool } from "@/lib/server/assistant";

export const POST = tool((b, d) => quoteCover(d, { district: b.district as string | number, days: Number(b.days), dailyCover: Number(b.daily_cover) }));
