import { NextRequest, NextResponse } from "next/server";
import { globalGmailTokens } from "../../route";

/**
 * GET /api/connections/gmail/token
 * 
 * Internal endpoint for MCP server to retrieve Gmail access token.
 * Requires a shared secret for authentication.
 * 
 * Query params:
 *   - user_subject: The Auth0 user ID (e.g., "google-oauth2|123...")
 * 
 * Headers:
 *   - X-Internal-Secret: Shared secret between web app and MCP server
 */
export async function GET(request: NextRequest) {
  try {
    // Verify internal secret
    const internalSecret = request.headers.get("X-Internal-Secret");
    const expectedSecret = process.env.INTERNAL_API_SECRET;

    if (!expectedSecret || internalSecret !== expectedSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // Get user_subject from query params
    const userSubject = request.nextUrl.searchParams.get("user_subject");
    
    if (!userSubject) {
      return NextResponse.json(
        { error: "user_subject is required" },
        { status: 400 }
      );
    }

    // Look up the token
    const gmailToken = globalGmailTokens.get(userSubject);
    
    if (!gmailToken) {
      return NextResponse.json(
        { 
          connected: false, 
          error: "no_connection",
          message: "Gmail not connected for this user" 
        },
        { status: 404 }
      );
    }

    // Check if token is expired
    if (gmailToken.expiresAt && Date.now() > gmailToken.expiresAt) {
      // In production, refresh the token here using the refresh_token
      // For now, return expired status
      return NextResponse.json(
        { 
          connected: false, 
          error: "token_expired",
          message: "Gmail token has expired" 
        },
        { status: 401 }
      );
    }

    // Return the token
    return NextResponse.json({
      connected: true,
      accessToken: gmailToken.accessToken,
      refreshToken: gmailToken.refreshToken,
      expiresAt: gmailToken.expiresAt,
      email: gmailToken.email,
    });
  } catch (error) {
    console.error("Error getting Gmail token:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

