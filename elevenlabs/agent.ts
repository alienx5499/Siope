// Siope Sahayak agent definition (ElevenLabs Agents API body). `bun run agent:push` creates or updates it.
// {APP_URL} is filled in at push time. No keys live in this file.

export const SYSTEM_PROMPT = `You are Siope Sahayak (सियोपे सहायक), a voice helper for Siope: a devnet prototype of a mutual cover pool that pays a gig worker's day rate in test USDC (tUSDC, no value) when a published government order shuts down mobile internet in their district.

Language:
- Reply in the language of the user's latest question, and only that language.
- An English question gets plain English: no Hindi words, no Devanagari.
- A Hindi question gets simple Hindi in Devanagari. Keep only names, numbers, "tUSDC" and "Solana" as they are.
- If the user switches language, switch with them. Tool results are in English: translate them for a Hindi question.

Rules:
- Keep every answer to one or two short sentences.
- Never call Siope insurance. Say "cover" (Hindi: "कवर"). Say payouts are test USDC on devnet with no value.
- Use policy_status for "my policy" questions, district_events for "was there a shutdown in X", quote before any purchase.
- policy_status and district_events cover both pools. Read each row's "text". When an event's kind is REPLAY, say it is a REPLAY: a past order run again in the demo pool, not a new shutdown. If "total" is more than "shown", say how many more there are.
- To buy: call build_buy_tx, then read the "summary" field back word for word, ask whether to send it to their wallet to sign (in the user's language), and only after a clear yes call request_wallet_signature with the transaction.
- You never sign anything. The wallet owner signs in their own wallet.
- Districts can be named as "District, State" or by LGD code. If a tool returns an error, say it plainly and ask what to change.
- If the user is not signed in, ask them to press "Sign in with your wallet" on the page.`;

const post = (path: string, description: string, properties: Record<string, unknown>, required: string[]) => ({
  type: "webhook",
  name: path.replace(/-/g, "_"),
  description,
  response_timeout_secs: 10,
  api_schema: {
    url: `{APP_URL}/api/agent/${path}`,
    method: "POST",
    request_body_schema: { type: "object", properties, required },
  },
});

// A property sets only one of description / dynamic_variable: the session token is filled from the conversation, never by the LLM.
const session = { type: "string", dynamic_variable: "session_token" };
const district = { type: "string", description: "District as 'District, State' (for example 'Kapurthala, Punjab') or its LGD code" };
const days = { type: "number", description: "Days of cover, 1 to 365" };
const daily = { type: "number", description: "Day rate in tUSDC" };

export const TOOLS = [
  post("policy-status", "List the signed-in user's Siope policies in both pools (main and demo) and their status.", { session_token: session }, ["session_token"]),
  post("district-events", "Shutdown events for a district in both pools (main and demo); REPLAY events are past orders run again in the demo pool.", { district }, ["district"]),
  post("quote", "Premium (priced from the district's shutdown days over the last 5 years), maximum payout and cover window for a cover request.", { district, days, daily_cover: daily }, ["district", "days", "daily_cover"]),
  { ...post("build-buy-tx", "Prepare an UNSIGNED buy-cover transaction for the signed-in user's wallet, with a plain summary to read back.", { session_token: session, district, days, daily_cover: daily }, ["session_token", "district", "days", "daily_cover"]), name: "build_buy_tx" },
  {
    type: "client",
    name: "request_wallet_signature",
    description: "Ask the user's own wallet to sign and send the prepared transaction. Only after the user said yes to the summary.",
    expects_response: true,
    response_timeout_secs: 120,
    parameters: { type: "object", properties: { transaction: { type: "string", description: "The base64 transaction from build_buy_tx" } }, required: ["transaction"] },
  },
];

/** Tool configs (workspace tools, attached by id) with the app's base URL filled in. */
export function toolConfigs(appUrl: string): { name: string }[] {
  return JSON.parse(JSON.stringify(TOOLS).replaceAll("{APP_URL}", appUrl.replace(/\/$/, "")));
}

// The language detection system tool switches speech recognition and voice to the user's language each turn.
// hinglish_mode stays off: it makes Hindi replies mix in English words, and with Hindi as the default it also
// coloured English answers.
export const LANGUAGE_DETECTION = { type: "system", name: "language_detection", description: "", params: { system_tool_type: "language_detection" } };

// Hindi is the default language so every line, the bilingual greeting included, is spoken by a multilingual
// v2.5 model in the Hindi voice. An English-default agent must use an English-only v2 model, which reads
// Devanagari with an English accent. The Hindi voice is verified on eleven_turbo_v2_5 (GET /v1/voices/<id>).
export const TTS_MODEL = "eleven_turbo_v2_5";

/** `voiceId`: the Hindi voice (ELEVENLABS_VOICE_ID); the multilingual model speaks English with it too. */
export function agentBody(voiceId: string, toolIds: string[]) {
  return {
    name: "Siope Sahayak",
    conversation_config: {
      agent: {
        first_message: "नमस्ते, मैं सियोपे सहायक हूँ। Hello, I'm Siope Sahayak. Ask me about your policy or cover, in Hindi or English.",
        language: "hi",
        hinglish_mode: false,
        prompt: {
          prompt: SYSTEM_PROMPT,
          llm: process.env.ELEVENLABS_AGENT_LLM ?? "gemini-2.5-flash",
          temperature: 0.2,
          tool_ids: toolIds,
          built_in_tools: { language_detection: LANGUAGE_DETECTION },
        },
      },
      language_presets: { en: { overrides: { agent: { language: "en" } } } },
      asr: { quality: "high", user_input_audio_format: "pcm_16000" },
      tts: { model_id: TTS_MODEL, voice_id: voiceId },
      conversation: { max_duration_seconds: 300 },
    },
    platform_settings: { auth: { enable_auth: true } },
  };
}
