// The agent's language behaviour is set by config: these checks fail if a change brings back mixed replies.
import { describe, expect, test } from "bun:test";
import { SYSTEM_PROMPT, TOOLS, TTS_MODEL, agentBody } from "../../elevenlabs/agent";

const body = agentBody("v1", ["t1"]);
const agent = body.conversation_config.agent;

// Each case: a question as a user would ask it, and the one language the reply must be in.
const CASES = [
  { q: "Was I paid for the Kapurthala shutdown?", lang: "en" },
  { q: "quote 7 days of cover in Muzaffarpur", lang: "en" },
  { q: "मेरी पॉलिसी का क्या हाल है?", lang: "hi" },
  { q: "क्या मुज़फ़्फ़रपुर में इंटरनेट बंद हुआ था?", lang: "hi" },
] as const;

const scriptOf = (text: string) => (/[ऀ-ॿ]/.test(text) ? "hi" : "en");

describe("agent language", () => {
  test("Hindi default on one multilingual model and the Hindi voice, English as a preset, never Hinglish", () => {
    expect(agent.language).toBe("hi");
    expect(agent.hinglish_mode).toBe(false);
    expect(agent.prompt.built_in_tools.language_detection.params.system_tool_type).toBe("language_detection");
    expect(Object.keys(body.conversation_config.language_presets)).toEqual(["en"]);
    expect(body.conversation_config.tts).toEqual({ model_id: TTS_MODEL, voice_id: "v1" });
    expect(TTS_MODEL).toMatch(/^eleven_(turbo|flash)_v2_5$/);
  });

  test.each(CASES)("$q can be answered in its own language", ({ q, lang }) => {
    // The language the detection tool would pick must be the default or a preset, so ASR and TTS follow it.
    expect(scriptOf(q)).toBe(lang);
    expect([agent.language, ...Object.keys(body.conversation_config.language_presets)]).toContain(lang);
  });

  test("the prompt asks for one language per reply and plain English for English", () => {
    expect(SYSTEM_PROMPT).toContain("Reply in the language of the user's latest question, and only that language.");
    expect(SYSTEM_PROMPT).toContain("An English question gets plain English: no Hindi words, no Devanagari.");
    expect(SYSTEM_PROMPT).toContain("A Hindi question gets simple Hindi in Devanagari.");
    // No instruction that invites a bilingual reply (the old prompt said "in both Hindi and English").
    expect(SYSTEM_PROMPT).not.toMatch(/दोनों|both Hindi and English|Hindi and English both/);
    // The Devanagari left in the prompt is the agent's own name and the Hindi word for cover, nothing to imitate.
    expect(SYSTEM_PROMPT.match(/[ऀ-ॿ][ऀ-ॿ\s]*/g)?.map((s) => s.trim())).toEqual(["सियोपे सहायक", "कवर"]);
  });

  test("the pool tools say they read both pools and the prompt tells the agent to say REPLAY", () => {
    const names = (n: string) => TOOLS.find((t) => t.name === n)!.description;
    expect(names("policy_status")).toContain("both pools");
    expect(names("district_events")).toContain("both pools");
    expect(SYSTEM_PROMPT).toContain("say it is a REPLAY");
  });
});
