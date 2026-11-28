import { cardPng } from "@/lib/server/cards";
import { cardRoute } from "@/lib/server/policy-route";

export const runtime = "nodejs";

export const GET = cardRoute("card.png", (card) => ({ body: new Uint8Array(cardPng(card)), type: "image/png" }));
