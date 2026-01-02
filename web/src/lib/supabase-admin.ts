type Auth0SessionUser = {
  sub?: string;
  email?: string;
  name?: string;
};

type Auth0Session = {
  user?: Auth0SessionUser;
} | null;

export async function upsertUserFromSession(session: Auth0Session) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const user = session?.user;
  const auth0Sub = user?.sub;
  if (!auth0Sub) return;

  const payload = {
    auth0_sub: auth0Sub,
    email: user?.email ?? null,
    name: user?.name ?? null,
  };

  await upsertUser(auth0Sub, payload);
}

async function upsertUser(auth0Sub: string, payload: Record<string, unknown>) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) return;

  try {
    const trimmedUrl = supabaseUrl.endsWith("/")
      ? supabaseUrl.slice(0, -1)
      : supabaseUrl;
    const res = await fetch(
      `${trimmedUrl}/rest/v1/users?on_conflict=auth0_sub`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] Upsert failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] Upsert error:", error);
  }
}

export async function upsertConnectionForAuth0Sub(options: {
  auth0Sub: string;
  provider: "gmail";
  scopes: string[];
  connectedAtIso: string;
}) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  const userId = await getUserIdByAuth0Sub(trimmedUrl, serviceRoleKey, options.auth0Sub);
  if (!userId) {
    console.warn("[UserSync] Could not resolve user id for connection upsert");
    return;
  }

  const payload = {
    user_id: userId,
    provider: options.provider,
    status: "connected",
    scopes: options.scopes,
    connected_at: options.connectedAtIso,
  };

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/connections?on_conflict=user_id,provider`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] Connection upsert failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] Connection upsert error:", error);
  }
}

export async function getConnectionsForAuth0Sub(auth0Sub: string) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return [];
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  const userId = await getUserIdByAuth0Sub(trimmedUrl, serviceRoleKey, auth0Sub);
  if (!userId) return [];

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/connections?user_id=eq.${encodeURIComponent(
        userId
      )}&select=provider,status,scopes,connected_at`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] Connection fetch failed: ${res.status} ${res.statusText} ${text}`
      );
      return [];
    }

    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("[UserSync] Connection fetch error:", error);
    return [];
  }
}

export async function disconnectConnectionForAuth0Sub(options: {
  auth0Sub: string;
  provider: "gmail";
}) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  const userId = await getUserIdByAuth0Sub(trimmedUrl, serviceRoleKey, options.auth0Sub);
  if (!userId) return;

  const payload = {
    status: "disconnected",
    connected_at: null,
  };

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/connections?user_id=eq.${encodeURIComponent(
        userId
      )}&provider=eq.${encodeURIComponent(options.provider)}`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] Connection disconnect failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] Connection disconnect error:", error);
  }
}

export async function deleteMcpTokensForAuth0Sub(auth0Sub: string) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/mcp_tokens?auth0_sub=eq.${encodeURIComponent(auth0Sub)}`,
      {
        method: "DELETE",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] MCP token delete failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] MCP token delete error:", error);
  }
}

export async function deleteMcpOAuthClientForAuth0Sub(auth0Sub: string) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/mcp_oauth_clients?auth0_sub=eq.${encodeURIComponent(
        auth0Sub
      )}`,
      {
        method: "DELETE",
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] MCP client delete failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] MCP client delete error:", error);
  }
}

export async function upsertMcpOAuthClient(options: {
  auth0Sub: string;
  clientId: string;
  clientSecret: string;
  codeVerifier?: string;
  codeChallenge?: string;
}) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  const payload = {
    auth0_sub: options.auth0Sub,
    client_id: options.clientId,
    client_secret: options.clientSecret,
    code_verifier: options.codeVerifier ?? null,
    code_challenge: options.codeChallenge ?? null,
  };

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/mcp_oauth_clients?on_conflict=auth0_sub`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] MCP client upsert failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] MCP client upsert error:", error);
  }
}

export async function getMcpOAuthClient(auth0Sub: string) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return null;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/mcp_oauth_clients?auth0_sub=eq.${encodeURIComponent(
        auth0Sub
      )}&select=client_id,client_secret,code_verifier`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] MCP client fetch failed: ${res.status} ${res.statusText} ${text}`
      );
      return null;
    }

    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return data[0] as {
        client_id: string;
        client_secret: string;
        code_verifier?: string | null;
      };
    }
  } catch (error) {
    console.error("[UserSync] MCP client fetch error:", error);
  }

  return null;
}

export async function upsertMcpTokens(options: {
  auth0Sub: string;
  accessToken: string;
  refreshToken?: string | null;
  expiresAtIso?: string | null;
}) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  const payload = {
    auth0_sub: options.auth0Sub,
    access_token: options.accessToken,
    refresh_token: options.refreshToken ?? null,
    expires_at: options.expiresAtIso ?? null,
  };

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/mcp_tokens?on_conflict=auth0_sub`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Prefer: "resolution=merge-duplicates",
        },
        body: JSON.stringify(payload),
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] MCP token upsert failed: ${res.status} ${res.statusText} ${text}`
      );
    }
  } catch (error) {
    console.error("[UserSync] MCP token upsert error:", error);
  }
}

export async function getMcpTokens(auth0Sub: string) {
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !serviceRoleKey) {
    console.warn("[UserSync] SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY missing");
    return null;
  }

  const trimmedUrl = supabaseUrl.endsWith("/")
    ? supabaseUrl.slice(0, -1)
    : supabaseUrl;

  try {
    const res = await fetch(
      `${trimmedUrl}/rest/v1/mcp_tokens?auth0_sub=eq.${encodeURIComponent(
        auth0Sub
      )}&select=access_token,refresh_token,expires_at`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!res.ok) {
      const text = await res.text();
      console.error(
        `[UserSync] MCP token fetch failed: ${res.status} ${res.statusText} ${text}`
      );
      return null;
    }

    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return data[0] as {
        access_token: string;
        refresh_token?: string | null;
        expires_at?: string | null;
      };
    }
  } catch (error) {
    console.error("[UserSync] MCP token fetch error:", error);
  }

  return null;
}

async function getUserIdByAuth0Sub(
  supabaseUrl: string,
  serviceRoleKey: string,
  auth0Sub: string
) {
  try {
    const upsertRes = await fetch(
      `${supabaseUrl}/rest/v1/users?on_conflict=auth0_sub&select=id`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
          Prefer: "resolution=merge-duplicates,return=representation",
        },
        body: JSON.stringify({ auth0_sub: auth0Sub }),
      }
    );

    if (upsertRes.ok) {
      const data = await upsertRes.json();
      if (Array.isArray(data) && data.length > 0) {
        return data[0].id as string | undefined;
      }
    }

    const res = await fetch(
      `${supabaseUrl}/rest/v1/users?auth0_sub=eq.${encodeURIComponent(auth0Sub)}&select=id`,
      {
        headers: {
          apikey: serviceRoleKey,
          Authorization: `Bearer ${serviceRoleKey}`,
        },
      }
    );

    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return data[0].id as string | undefined;
    }
  } catch (error) {
    console.error("[UserSync] User lookup error:", error);
  }

  return null;
}
