import { Auth0Client } from "@auth0/nextjs-auth0/server";

/**
 * Auth0 Client Singleton
 * 
 * Used for:
 * - Checking user sessions (getSession)
 * - Getting access tokens (getAccessToken)
 * - Handling auth routes via middleware
 */
export const auth0 = new Auth0Client({
  // Explicitly set the base URL to avoid "Invalid URL" errors
  appBaseUrl: process.env.APP_BASE_URL || "http://localhost:3000",
});
