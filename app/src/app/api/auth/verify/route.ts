import { cookies, headers } from "next/headers";
import { authFromEnv, issueToken } from "@siope/adapters/auth";
import { SESSION_COOKIE, sessionSecret } from "@/lib/server/session";

export async function POST(req: Request) {
  const { message, signature } = (await req.json()) as { message?: string; signature?: string };
  const jar = await cookies();
  const nonce = jar.get("siope_nonce")?.value;
  const domain = (await headers()).get("host") ?? "";
  if (!message || !signature || !nonce) return Response.json({ error: "missing message, signature or nonce" }, { status: 400 });
  try {
    const session = await authFromEnv().verify(message, Buffer.from(signature, "base64"), { domain, nonce });
    const token = await issueToken(sessionSecret(), session);
    jar.delete("siope_nonce");
    jar.set(SESSION_COOKIE, token, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", maxAge: 86_400, path: "/" });
    return Response.json({ wallet: session.wallet, token });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 401 });
  }
}
