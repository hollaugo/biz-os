import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { getMcpTokens } from "@/lib/supabase-admin";

export async function GET() {
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.json({ connected: false }, { status: 401 });
  }

  const tokens = await getMcpTokens(session.user.sub);
  if (!tokens?.access_token) {
    return NextResponse.json({ connected: false });
  }

  const expiresAt = tokens.expires_at || null;
  const expired = expiresAt ? new Date(expiresAt).getTime() < Date.now() : false;

  return NextResponse.json({
    connected: !expired,
    expiresAt,
    expired,
  });
}
