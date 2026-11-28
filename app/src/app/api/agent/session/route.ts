// Signed conversation URL for the voice assistant, so the agent can stay private (needs ELEVENLABS_API_KEY).
export async function GET() {
  const key = process.env.ELEVENLABS_API_KEY;
  const agentId = process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID;
  if (!key || !agentId) return Response.json({ error: "Add ELEVENLABS_API_KEY and NEXT_PUBLIC_ELEVENLABS_AGENT_ID to enable Siope Sahayak." }, { status: 503 });
  const res = await fetch(`https://api.elevenlabs.io/v1/convai/conversation/get-signed-url?agent_id=${encodeURIComponent(agentId)}`, {
    headers: { "xi-api-key": key },
    cache: "no-store",
  });
  if (!res.ok) return Response.json({ error: `ElevenLabs: ${res.status}` }, { status: 502 });
  const { signed_url } = (await res.json()) as { signed_url: string };
  return Response.json({ signedUrl: signed_url });
}
