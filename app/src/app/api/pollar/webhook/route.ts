// Pollar webhook endpoint (Pollar documents webhooks as upcoming). Off until POLLAR_WEBHOOK_SECRET is set.
// A premium payment to the issuer settles the payer's open order; the chain check is still the proof.
import { handlePollarWebhook } from "@siope/core/flows/pollar-webhook";
import { pollar } from "@/lib/server/pollar";

export async function POST(req: Request) {
  const secret = process.env.POLLAR_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: "Pollar webhooks are off on this deployment." }, { status: 404 });
  const p = await pollar();
  const a = await handlePollarWebhook({ ...p, secret }, await req.text(), req.headers.get("x-pollar-signature") ?? "");
  return Response.json(a.body, { status: a.status });
}
