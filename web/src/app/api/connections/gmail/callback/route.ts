import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "@/lib/auth0";
import { upsertConnectionForAuth0Sub } from "@/lib/supabase-admin";
import { globalGmailTokens } from "../../route";

/**
 * GET /api/connections/gmail/callback
 * 
 * Handles the OAuth callback from Google after Gmail authorization.
 * Exchanges the code for tokens directly with Google and stores them.
 */
export async function GET(request: NextRequest) {
  try {
    const session = await auth0.getSession();
    
    if (!session) {
      return NextResponse.redirect(new URL("/auth/login", process.env.APP_BASE_URL!));
    }

    const searchParams = request.nextUrl.searchParams;
    const code = searchParams.get("code");
    const state = searchParams.get("state");
    const error = searchParams.get("error");
    const errorDescription = searchParams.get("error_description");

    // Handle errors from Google
    if (error) {
      console.error("Google OAuth error:", error, errorDescription);
      return NextResponse.redirect(
        new URL(`/connections?error=${encodeURIComponent(error)}&message=${encodeURIComponent(errorDescription || "")}`, process.env.APP_BASE_URL!)
      );
    }

    if (!code) {
      return NextResponse.redirect(
        new URL("/connections?error=no_code", process.env.APP_BASE_URL!)
      );
    }

    // Parse state to get return URL and verify user
    let returnTo = "/connections";
    let stateUserSub: string | null = null;
    if (state) {
      try {
        const stateData = JSON.parse(Buffer.from(state, "base64url").toString());
        returnTo = stateData.returnTo || "/connections";
        stateUserSub = stateData.userSub;
      } catch {
        // Ignore state parsing errors
      }
    }

    // Verify state matches current user (CSRF protection)
    if (stateUserSub && stateUserSub !== session.user.sub) {
      console.error("State user mismatch - possible CSRF");
      return NextResponse.redirect(
        new URL("/connections?error=invalid_state", process.env.APP_BASE_URL!)
      );
    }

    // Exchange code for tokens directly with Google
    const googleClientId = process.env.GOOGLE_CLIENT_ID;
    const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const redirectUri = `${process.env.APP_BASE_URL}/api/connections/gmail/callback`;

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: googleClientId!,
        client_secret: googleClientSecret!,
        code: code,
        redirect_uri: redirectUri,
      }),
    });

    if (!tokenResponse.ok) {
      const errorData = await tokenResponse.text();
      console.error("Google token exchange failed:", errorData);
      return NextResponse.redirect(
        new URL("/connections?error=token_exchange_failed", process.env.APP_BASE_URL!)
      );
    }

    const tokens = await tokenResponse.json();
    
    console.log("[Gmail Callback] Token exchange successful, got refresh_token:", !!tokens.refresh_token);
    
    // Store the tokens for this user
    const userSub = session.user.sub;
    
    globalGmailTokens.set(userSub, {
      accessToken: tokens.access_token,
      refreshToken: tokens.refresh_token, // This should now be a valid Google refresh token
      expiresAt: Date.now() + (tokens.expires_in || 3600) * 1000,
      email: session.user.email,
    });

    console.log(`[INFO] Gmail connected for user: ${userSub} (has refresh token: ${!!tokens.refresh_token})`);

    const scopeParam = searchParams.get("scope") || "";
    const scopes = scopeParam.split(" ").map((scope) => scope.trim()).filter(Boolean);
    await upsertConnectionForAuth0Sub({
      auth0Sub: userSub,
      provider: "gmail",
      scopes,
      connectedAtIso: new Date().toISOString(),
    });

    // Redirect back to connections page with success
    return NextResponse.redirect(
      new URL(`${returnTo}?connected=gmail`, process.env.APP_BASE_URL!)
    );
  } catch (error) {
    console.error("Error in Gmail callback:", error);
    return NextResponse.redirect(
      new URL("/connections?error=callback_failed", process.env.APP_BASE_URL!)
    );
  }
}
