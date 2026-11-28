// Shared shape of the /api/policy/[address]/* routes: resolve the policy or answer 404.
import "server-only";
import type { PolicyView } from "@siope/core/flows/interfaces";
import { findPolicy } from "./views";

type Found = { policy: PolicyView; pool: "main" | "demo"; address: string };

export function policyRoute(handler: (found: Found) => Promise<Response>) {
  return async (_req: Request, ctx: { params: Promise<{ address: string }> }) => {
    const { address } = await ctx.params;
    const found = await findPolicy(address);
    if (!found) return new Response("policy not found", { status: 404 });
    return handler({ ...found, address });
  };
}
