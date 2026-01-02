import { getMcpOAuthClient, getMcpTokens, upsertMcpTokens } from "@/lib/supabase-admin";

const DEFAULT_MCP_URL = "http://localhost:8001/mcp";

export function getEmailMcpBaseUrl() {
  const envUrl = process.env.EMAIL_MCP_URL || DEFAULT_MCP_URL;
  const withoutMcp = envUrl.endsWith("/mcp")
    ? envUrl.slice(0, -4)
    : envUrl;
  return withoutMcp.endsWith("/")
    ? withoutMcp.slice(0, -1)
    : withoutMcp;
}

export function getEmailMcpUrl() {
  return `${getEmailMcpBaseUrl()}/mcp`;
}

export async function getMcpAccessTokenForAuth0Sub(auth0Sub: string) {
  const tokens = await getMcpTokens(auth0Sub);
  if (!tokens?.access_token) return null;

  if (!tokens.expires_at) return tokens.access_token;

  const expiresAt = new Date(tokens.expires_at).getTime();
  const now = Date.now();

  if (Number.isNaN(expiresAt) || expiresAt > now + 30_000) {
    return tokens.access_token;
  }

  if (!tokens.refresh_token) return null;

  const client = await getMcpOAuthClient(auth0Sub);
  if (!client) return null;

  const baseUrl = getEmailMcpBaseUrl();
  const tokenResponse = await fetch(`${baseUrl}/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({
      grant_type: "refresh_token",
      refresh_token: tokens.refresh_token,
      client_id: client.client_id,
      client_secret: client.client_secret,
    }),
  });

  if (!tokenResponse.ok) return null;
  const refreshed = await tokenResponse.json();

  const expiresIn = typeof refreshed.expires_in === "number" ? refreshed.expires_in : null;
  const expiresAtIso = expiresIn
    ? new Date(Date.now() + expiresIn * 1000).toISOString()
    : null;

  await upsertMcpTokens({
    auth0Sub,
    accessToken: refreshed.access_token,
    refreshToken: refreshed.refresh_token || tokens.refresh_token,
    expiresAtIso,
  });

  return refreshed.access_token as string;
}
