import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { getConnectionsForAuth0Sub } from "@/lib/supabase-admin";

/**
 * GET /api/connections
 * 
 * Returns the list of available connections and their status for the current user.
 * Checks Auth0 user profile for linked identities.
 */
export async function GET() {
  try {
    const session = await auth0.getSession();
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // For now, we'll check if user has gmail connection stored
    // In production, you'd check Auth0's user identities or your own DB
    const connections = [
      {
        id: "gmail",
        name: "Gmail",
        provider: "gmail",
        connected: false, // Will be updated when we implement connection storage
        email: null as string | null,
        connectedAt: null as string | null,
      },
    ];

    // Prefer Supabase connections if configured, fall back to in-memory tokens
    const userSub = session.user.sub;
    const supabaseConnections = await getConnectionsForAuth0Sub(userSub);
    const gmailConnection = supabaseConnections.find(
      (connection: { provider?: string; status?: string; connected_at?: string | null }) =>
        connection.provider === "gmail" && connection.status === "connected"
    );

    if (gmailConnection) {
      connections[0].connected = true;
      connections[0].connectedAt = gmailConnection.connected_at || null;
      connections[0].email = session.user.email || "Connected";
    } else {
      const gmailToken = globalGmailTokens.get(userSub);
      if (gmailToken) {
        connections[0].connected = true;
        connections[0].email = gmailToken.email || "Connected";
      }
    }

    return NextResponse.json({ connections });
  } catch (error) {
    console.error("Error fetching connections:", error);
    return NextResponse.json(
      { error: "Failed to fetch connections" },
      { status: 500 }
    );
  }
}

// Simple in-memory storage for Gmail tokens
// In production, use a database!
interface GmailToken {
  accessToken: string;
  refreshToken?: string;
  expiresAt?: number;
  email?: string;
}

export const globalGmailTokens = new Map<string, GmailToken>();
