// Off-chain JSON for the tUSDC mint's Metaplex metadata URI, so wallets show a name, description and logo.
import { tusdcMetadataJson } from "@siope/core/model/token";
import { APP_URL } from "@/lib/server/views";
import { CACHE_STATIC } from "@/lib/server/cache";

export const dynamic = "force-static";

export function GET() {
  return Response.json(tusdcMetadataJson(APP_URL), { headers: { "cache-control": CACHE_STATIC } });
}
