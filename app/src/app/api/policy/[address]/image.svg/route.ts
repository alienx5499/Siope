import { renderCard } from "@siope/core/card";
import { cardRoute } from "@/lib/server/policy-route";

export const GET = cardRoute("image.svg", (card) => ({ body: renderCard(card), type: "image/svg+xml; charset=utf-8" }));
