// Creates or updates the Siope Sahayak agent and its server tools from elevenlabs/agent.ts.
// `bun run agent:push -- --base-url https://<deployed-app>` (falls back to APP_URL). Needs ELEVENLABS_API_KEY + ELEVENLABS_VOICE_ID
// (the Hindi voice), used for both languages.
// Tools are matched by name and the agent by ELEVENLABS_AGENT_ID (or by name), so reruns update in place.
import { readFile, writeFile } from "node:fs/promises";
import { agentBody, toolConfigs } from "../elevenlabs/agent";

const API = "https://api.elevenlabs.io/v1/convai";
type Env = Record<string, string | undefined>;

async function call<T>(http: typeof fetch, key: string, method: string, path: string, body?: unknown): Promise<T> {
  const res = await http(`${API}${path}`, {
    method,
    headers: { "xi-api-key": key, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`ElevenLabs ${method} ${path} failed: ${res.status} ${await res.text()}`);
  return (await res.json()) as T;
}

type ToolList = { tools: { id: string; tool_config: { name: string } }[] };
type AgentList = { agents: { agent_id: string; name: string }[] };

export async function pushAgent(env: Env, baseUrl: string | undefined, http: typeof fetch = fetch): Promise<{ agentId: string; toolIds: string[] }> {
  const key = env.ELEVENLABS_API_KEY;
  const voice = env.ELEVENLABS_VOICE_ID;
  if (!key || !voice || !baseUrl) throw new Error("Set ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID and --base-url (or APP_URL): the deployed app URL the tools call.");
  const existing = new Map((await call<ToolList>(http, key, "GET", "/tools")).tools.map((t) => [t.tool_config.name, t.id]));
  const toolIds = await Promise.all(
    toolConfigs(baseUrl).map(async (cfg) => {
      const id = existing.get(cfg.name);
      if (id) return (await call<{ id: string }>(http, key, "PATCH", `/tools/${id}`, { tool_config: cfg })).id ?? id;
      return (await call<{ id: string }>(http, key, "POST", "/tools", { tool_config: cfg })).id;
    }),
  );
  const body = agentBody(voice, toolIds);
  const agentId = env.ELEVENLABS_AGENT_ID || (await call<AgentList>(http, key, "GET", "/agents?page_size=100")).agents.find((a) => a.name === body.name)?.agent_id;
  if (agentId) {
    await call(http, key, "PATCH", `/agents/${agentId}`, body);
    return { agentId, toolIds };
  }
  return { agentId: (await call<{ agent_id: string }>(http, key, "POST", "/agents/create", body)).agent_id, toolIds };
}

/** Sets only the agent id lines in an env file's text (adds them if missing). */
export function withAgentId(text: string, id: string): string {
  let out = text;
  for (const name of ["ELEVENLABS_AGENT_ID", "NEXT_PUBLIC_ELEVENLABS_AGENT_ID"]) {
    const line = new RegExp(`^${name}=.*$`, "m");
    out = line.test(out) ? out.replace(line, `${name}=${id}`) : `${out.replace(/\n?$/, "\n")}${name}=${id}\n`;
  }
  return out;
}

if (import.meta.main) {
  const i = process.argv.indexOf("--base-url");
  const baseUrl = i > 0 ? process.argv[i + 1] : process.env.APP_URL;
  const { agentId, toolIds } = await pushAgent(process.env, baseUrl);
  const envFile = new URL("../.env", import.meta.url).pathname;
  const text = await readFile(envFile, "utf8").catch(() => "");
  await writeFile(envFile, withAgentId(text, agentId));
  console.log(`agent ready: ${agentId} (${toolIds.length} tools -> ${baseUrl}/api/agent/*). Agent id written to .env; set NEXT_PUBLIC_ELEVENLABS_AGENT_ID on the host too.`);
}
