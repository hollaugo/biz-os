import { NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";

/**
 * GET /api/connections/gmail/authorize
 * 
 * Initiates direct Google OAuth flow for Gmail access.
 * Goes directly to Google (not through Auth0) to ensure we get proper
 * refresh tokens with offline access.
 */
export async function GET() {
  try {
    const session = await auth0.getSession();
    
    if (!session) {
      return NextResponse.redirect(new URL("/auth/login", process.env.APP_BASE_URL!));
    }

    // Use Google OAuth directly (not through Auth0)
    // This ensures we get proper refresh tokens
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    const redirectUri = `${process.env.APP_BASE_URL}/api/connections/gmail/callback`;
    
    if (!googleClientId) {
      console.error("GOOGLE_CLIENT_ID not set");
      return NextResponse.redirect(new URL("/connections?error=config_missing", process.env.APP_BASE_URL!));
    }
    
    // Generate a state parameter to prevent CSRF (include user sub for token storage)
    const state = Buffer.from(JSON.stringify({
      returnTo: "/connections",
      userSub: session.user.sub,
      timestamp: Date.now(),
    })).toString("base64url");

    // Build Google's authorization URL directly
    const params = new URLSearchParams({
      response_type: "code",
      client_id: googleClientId,
      redirect_uri: redirectUri,
      // Gmail scopes
      scope: [
        "https://www.googleapis.com/auth/gmail.readonly",
        "https://www.googleapis.com/auth/gmail.send",
        "https://www.googleapis.com/auth/gmail.compose",
        "https://www.googleapis.com/auth/userinfo.email",
      ].join(" "),
      state: state,
      // Critical: request offline access to get refresh token
      access_type: "offline",
      // Force consent to always get a new refresh token
      prompt: "consent",
    });

    const authorizeUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    
    console.log("[Gmail Auth] Redirecting to Google OAuth");
    return NextResponse.redirect(authorizeUrl);
  } catch (error) {
    console.error("Error starting Gmail authorization:", error);
    return NextResponse.redirect(new URL("/connections?error=auth_failed", process.env.APP_BASE_URL!));
  }
}

