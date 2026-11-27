import { expect, test } from "bun:test";
import { ElevenLabsVoice } from "../src/voice";

test("TTS posts Hindi text to the voice and returns the audio bytes", async () => {
  let body = "";
  const http = (async (url: string, init: RequestInit) => {
    expect(url).toContain("/v1/text-to-speech/voice1");
    body = String(init.body);
    return new Response(new Uint8Array([1, 2, 3]));
  }) as unknown as typeof fetch;
  const audio = await new ElevenLabsVoice("key", "voice1", http).speak("नमस्ते");
  expect([...audio]).toEqual([1, 2, 3]);
  expect(JSON.parse(body)).toMatchObject({ text: "नमस्ते", language_code: "hi" });
});

test("TTS errors are loud", async () => {
  const http = (async () => new Response("quota", { status: 429 })) as unknown as typeof fetch;
  await expect(new ElevenLabsVoice("key", "v", http).speak("x")).rejects.toThrow("429");
});
