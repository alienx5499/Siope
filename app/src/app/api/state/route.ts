import { eventRows, poolStats } from "@/lib/server/views";
import { features } from "@/lib/server/deps";

export async function GET() {
  const [main, demo, mainEvents, demoEvents] = await Promise.all([poolStats("main"), poolStats("demo"), eventRows("main"), eventRows("demo")]);
  return Response.json({ main, demo, events: [...demoEvents, ...mainEvents].slice(0, 40), features }, { headers: { "cache-control": "no-store" } });
}
