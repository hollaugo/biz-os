import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { getEmailMcpBaseUrl } from "@/lib/mcp-auth";
import { upsertMcpOAuthClient } from "@/lib/supabase-admin";
import { generateCodeChallenge, generateCodeVerifier } from "@/lib/pkce";

const DEFAULT_SCOPES = "email:read email:write";

export async function GET() {
  const session = await auth0.getSession();
  if (!session) {
    return NextResponse.redirect(new URL("/auth/login", process.env.APP_BASE_URL!));
  }

  const auth0Sub = session.user.sub;
  const baseUrl = getEmailMcpBaseUrl();
  const redirectUri = `${process.env.APP_BASE_URL || "http://localhost:3000"}/api/mcp/callback`;

  const registerPayload = {
    client_name: "biz-in-a-box-web",
    redirect_uris: [redirectUri],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "client_secret_post",
  };

  const registerRes = await fetch(`${baseUrl}/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(registerPayload),
  });

  if (!registerRes.ok) {
    const text = await registerRes.text();
    console.error("[MCP Auth] Client registration failed:", text);
    return NextResponse.redirect(
      new URL("/connections?error=mcp_register_failed", process.env.APP_BASE_URL!)
    );
  }

  const registration = await registerRes.json();
  const clientId = registration.client_id as string | undefined;
  const clientSecret = registration.client_secret as string | undefined;

  if (!clientId || !clientSecret) {
    console.error("[MCP Auth] Missing client credentials from registration");
    return NextResponse.redirect(
      new URL("/connections?error=mcp_register_missing", process.env.APP_BASE_URL!)
    );
  }

  const codeVerifier = generateCodeVerifier();
  const codeChallenge = generateCodeChallenge(codeVerifier);

  await upsertMcpOAuthClient({
    auth0Sub,
    clientId,
    clientSecret,
    codeVerifier,
    codeChallenge,
  });

  const state = Buffer.from(
    JSON.stringify({
      auth0Sub,
      clientId,
      timestamp: Date.now(),
    })
  ).toString("base64url");

  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: DEFAULT_SCOPES,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  return NextResponse.redirect(`${baseUrl}/authorize?${params.toString()}`);
}
