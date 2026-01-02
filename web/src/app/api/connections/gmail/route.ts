import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { globalGmailTokens } from "../route";
import { disconnectConnectionForAuth0Sub } from "@/lib/supabase-admin";

/**
 * DELETE /api/connections/gmail
 * 
 * Disconnects the user's Gmail account.
 */
export async function DELETE() {
  try {
    const session = await auth0.getSession();
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userSub = session.user.sub;
    
    // Remove the stored token
    globalGmailTokens.delete(userSub);
    await disconnectConnectionForAuth0Sub({ auth0Sub: userSub, provider: "gmail" });
    
    console.log(`[INFO] Gmail disconnected for user: ${userSub}`);

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Error disconnecting Gmail:", error);
    return NextResponse.json(
      { error: "Failed to disconnect" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/connections/gmail
 * 
 * Get the Gmail connection status and token for the current user.
 * Used by the MCP server to get the Gmail access token.
 */
export async function GET() {
  try {
    const session = await auth0.getSession();
    
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userSub = session.user.sub;
    const gmailToken = globalGmailTokens.get(userSub);
    
    if (!gmailToken) {
      return NextResponse.json({ connected: false });
    }

    // Check if token is expired
    if (gmailToken.expiresAt && Date.now() > gmailToken.expiresAt) {
      // Token expired - would need to refresh here
      // For now, mark as disconnected
      return NextResponse.json({ 
        connected: false, 
        error: "token_expired" 
      });
    }

    return NextResponse.json({
      connected: true,
      email: gmailToken.email,
      // Don't expose the actual token in this endpoint
      // MCP server should call a separate internal endpoint
    });
  } catch (error) {
    console.error("Error getting Gmail connection:", error);
    return NextResponse.json(
      { error: "Failed to get connection" },
      { status: 500 }
    );
  }
}
