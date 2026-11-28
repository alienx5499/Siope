import { policyStatus } from "@siope/core/flows/assistant";
import { tool } from "@/lib/server/assistant";

export const POST = tool((b, d) => policyStatus(d, String(b.wallet)), true);
