import { cookies } from "next/headers";

export async function GET() {
  const nonce = crypto.randomUUID().replace(/-/g, "");
  (await cookies()).set("siope_nonce", nonce, { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 600, path: "/" });
  return Response.json({ nonce });
}
