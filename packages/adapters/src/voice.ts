// ElevenLabs text to speech for the Hindi payout voice note.
import type { VoiceSynth } from "@siope/core/flows/interfaces";

export const TTS_MODEL = process.env.ELEVENLABS_TTS_MODEL ?? "eleven_v3";
export const DEFAULT_VOICE = process.env.ELEVENLABS_VOICE_ID ?? "";

export class ElevenLabsVoice implements VoiceSynth {
  constructor(
    private readonly apiKey: string,
    private readonly voiceId: string,
    private readonly http: typeof fetch = fetch,
  ) {}

  async speak(text: string): Promise<Uint8Array> {
    const res = await this.http(`https://api.elevenlabs.io/v1/text-to-speech/${this.voiceId}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": this.apiKey, "content-type": "application/json" },
      body: JSON.stringify({ text, model_id: TTS_MODEL, language_code: "hi" }),
    });
    if (!res.ok) throw new Error(`ElevenLabs TTS failed: ${res.status} ${await res.text()}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}

/** null when ELEVENLABS_API_KEY or ELEVENLABS_VOICE_ID is missing; callers show the "add key" state. */
export function voiceFromEnv(): VoiceSynth | null {
  const key = process.env.ELEVENLABS_API_KEY;
  return key && DEFAULT_VOICE ? new ElevenLabsVoice(key, DEFAULT_VOICE) : null;
}
