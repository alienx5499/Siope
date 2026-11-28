import { districtEvents } from "@siope/core/flows/assistant";
import { tool } from "@/lib/server/assistant";

export const POST = tool((b, d) => districtEvents(d, b.district as string | number));
