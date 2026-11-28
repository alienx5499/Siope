// Server tools for the voice assistant: parse the request, check the session, call the flow.
import "server-only";
import type { AssistantDeps } from "@siope/core/flows/assistant";
import { deps } from "./deps";
import { RISK_DAYS } from "./dataset";
import { sessionFromToken } from "./session";

export async function assistantDeps(): Promise<AssistantDeps> {
  const d = deps();
  const pool = await d.readers.demo.poolState();
  const t = pool.terms;
  return {
    reader: d.readers.demo,
    tx: d.tx,
    terms: {
      premiumBps: t.premiumBps,
      maxExposureBps: t.maxExposureBps,
      maxDaysPerEvent: t.maxDaysPerEvent,
      waitingSecs: Number(t.waitingSecs),
      claimGraceSecs: Number(t.claimGraceSecs),
      demo: t.demo,
    },
    riskDaysPerYear: RISK_DAYS,
    now: () => Math.floor(Date.now() / 1000),
  };
}

/** Wraps a tool: JSON body in, JSON out, errors as a short message the assistant can read aloud. */
export function tool<T>(run: (body: Record<string, unknown>, d: AssistantDeps) => Promise<T> | T, needsSession = false) {
  return async (req: Request) => {
    try {
      const body = (await req.json()) as Record<string, unknown>;
      if (needsSession) {
        const s = await sessionFromToken(String(body.session_token ?? ""));
        if (!s) return Response.json({ error: "Please sign in with your wallet first." }, { status: 401 });
        body.wallet = s.wallet;
      }
      return Response.json(await run(body, await assistantDeps()));
    } catch (e) {
      return Response.json({ error: (e as Error).message }, { status: 400 });
    }
  };
}
