import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { getEmailMcpBaseUrl } from "@/lib/mcp-auth";
import { getMcpOAuthClient, upsertMcpTokens } from "@/lib/supabase-admin";

export async function GET(request: NextRequest) {
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.redirect(new URL("/auth/login", process.env.APP_BASE_URL!));
  }

  const searchParams = request.nextUrl.searchParams;
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const error = searchParams.get("error");

  if (error) {
    console.error("[MCP Auth] Authorize error:", error);
    return NextResponse.redirect(
      new URL(`/connections?error=${encodeURIComponent(error)}`, process.env.APP_BASE_URL!)
    );
  }

  if (!code || !state) {
    return NextResponse.redirect(
      new URL("/connections?error=mcp_missing_code", process.env.APP_BASE_URL!)
    );
  }

  let stateData: { auth0Sub?: string; clientId?: string } | null = null;
  try {
    stateData = JSON.parse(Buffer.from(state, "base64url").toString());
  } catch {
    stateData = null;
  }

  const auth0Sub = stateData?.auth0Sub;
  if (!auth0Sub || auth0Sub !== session.user.sub) {
    return NextResponse.redirect(
      new URL("/connections?error=mcp_state_mismatch", process.env.APP_BASE_URL!)
    );
  }

  const client = await getMcpOAuthClient(auth0Sub);
  if (!client || !client.client_id || !client.client_secret) {
    return NextResponse.redirect(
      new URL("/connections?error=mcp_client_missing", process.env.APP_BASE_URL!)
    );
  }

  if (!client.code_verifier) {
    return NextResponse.redirect(
      new URL("/connections?error=mcp_code_verifier_missing", process.env.APP_BASE_URL!)
    );
  }

  const redirectUri = `${process.env.APP_BASE_URL || "http://localhost:3000"}/api/mcp/callback`;
  const baseUrl = getEmailMcpBaseUrl();

  const tokenRes = await fetch(`${baseUrl}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: client.client_id,
      client_secret: client.client_secret,
      code,
      redirect_uri: redirectUri,
      code_verifier: client.code_verifier,
    }),
  });

  if (!tokenRes.ok) {
    const text = await tokenRes.text();
    console.error("[MCP Auth] Token exchange failed:", text);
    return NextResponse.redirect(
      new URL("/connections?error=mcp_token_failed", process.env.APP_BASE_URL!)
    );
  }

  const tokens = await tokenRes.json();
  const expiresIn = typeof tokens.expires_in === "number" ? tokens.expires_in : null;
  const expiresAtIso = expiresIn
    ? new Date(Date.now() + expiresIn * 1000).toISOString()
    : null;

  await upsertMcpTokens({
    auth0Sub,
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAtIso,
  });

  return NextResponse.redirect(
    new URL("/connections?connected=mcp", process.env.APP_BASE_URL!)
  );
}
