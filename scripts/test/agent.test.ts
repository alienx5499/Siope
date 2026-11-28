import { expect, test } from "bun:test";
import { pushAgent, withAgentId } from "../agent-push";

type Sent = { url: string; method: string; body: string };

function fakeApi(existingTool?: string, existingAgent?: string) {
  const sent: Sent[] = [];
  const http = (async (url: string, init: RequestInit) => {
    sent.push({ url, method: String(init.method), body: String(init.body ?? "") });
    if (url.endsWith("/tools") && init.method === "GET") return Response.json({ tools: existingTool ? [{ id: "t_old", tool_config: { name: existingTool } }] : [] });
    if (url.includes("/agents?")) return Response.json({ agents: existingAgent ? [{ agent_id: existingAgent, name: "Siope Sahayak" }] : [] });
    if (url.endsWith("/agents/create")) return Response.json({ agent_id: "agent_new" });
    return Response.json({ id: `t_${sent.length}` });
  }) as unknown as typeof fetch;
  return { sent, http };
}

const env = { ELEVENLABS_API_KEY: "secret-k", ELEVENLABS_VOICE_ID: "v1" };

test("creates tools pointing at the app, then the agent with their ids; no key in any body", async () => {
  const { sent, http } = fakeApi();
  const r = await pushAgent(env, "https://siope.example/", http);
  expect(r.agentId).toBe("agent_new");
  expect(r.toolIds).toHaveLength(5);
  const bodies = sent.map((s) => s.body).join("\n");
  expect(bodies).toContain("https://siope.example/api/agent/build-buy-tx");
  expect(bodies).toContain("request_wallet_signature");
  expect(bodies).not.toContain("secret-k");
  const agent = JSON.parse(sent.find((s) => s.url.endsWith("/agents/create"))!.body);
  expect(agent.conversation_config.agent.prompt.tool_ids).toEqual(r.toolIds);
  expect(agent.conversation_config.tts.voice_id).toBe("v1");
  expect(agent.conversation_config.conversation.max_duration_seconds).toBeLessThanOrEqual(300);
});

test("session token is a dynamic variable only (the LLM never fills it)", async () => {
  const { sent, http } = fakeApi();
  await pushAgent(env, "https://siope.example", http);
  const buy = sent.map((s) => s.body).find((b) => b.includes('"build_buy_tx"'))!;
  const prop = JSON.parse(buy).tool_config.api_schema.request_body_schema.properties.session_token;
  expect(prop).toEqual({ type: "string", dynamic_variable: "session_token" });
});

test("updates existing tools and agent in place, refuses without keys", async () => {
  const { sent, http } = fakeApi("quote", "agent_old");
  const r = await pushAgent(env, "https://siope.example", http);
  expect(r.agentId).toBe("agent_old");
  expect(sent.some((s) => s.method === "PATCH" && s.url.endsWith("/tools/t_old"))).toBe(true);
  expect(sent.some((s) => s.method === "PATCH" && s.url.endsWith("/agents/agent_old"))).toBe(true);
  await expect(pushAgent({}, "u", http)).rejects.toThrow("ELEVENLABS_API_KEY");
});

test("writes only the agent id lines of the env file", () => {
  const before = "A=1\nELEVENLABS_AGENT_ID=\nB=2";
  const after = withAgentId(before, "agent_x");
  expect(after).toBe("A=1\nELEVENLABS_AGENT_ID=agent_x\nB=2\nNEXT_PUBLIC_ELEVENLABS_AGENT_ID=agent_x\n");
});
