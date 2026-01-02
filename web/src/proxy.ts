import { NextRequest, NextResponse } from "next/server";
import { auth0 } from "./lib/auth0";

/**
 * Proxy (Next.js 16)
 * 
 * Replaces middleware.ts in Next.js 16.
 */

// Public routes that don't need auth checks
const PUBLIC_ROUTES = ["/", "/_next", "/favicon.ico"];

// Internal API routes (secured by X-Internal-Secret header, not session)
const INTERNAL_API_ROUTES = ["/api/connections/gmail/token"];

// Public API routes that should not be forced through login redirects.
// These routes do their own auth checks (or are used by client libraries that don't follow redirects well).
const PUBLIC_API_ROUTES = ["/api/chat", "/api/agent"];

function isPublicRoute(pathname: string): boolean {
  return PUBLIC_ROUTES.some(route => 
    pathname === route || pathname.startsWith(route + "/")
  );
}

function isInternalApiRoute(pathname: string): boolean {
  return INTERNAL_API_ROUTES.some(route => pathname.startsWith(route));
}

function isPublicApiRoute(pathname: string): boolean {
  return PUBLIC_API_ROUTES.some(route => pathname === route || pathname.startsWith(route + "/"));
}

export default async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Auth routes - always let Auth0 handle these
  if (pathname.startsWith("/auth")) {
    try {
      return await auth0.middleware(request);
    } catch (error) {
      console.error("Auth middleware error:", error);
      // Clear cookies and redirect to home on auth errors
      const response = NextResponse.redirect(new URL("/", request.url));
      response.cookies.set("appSession", "", { maxAge: 0 });
      return response;
    }
  }

  // Public routes - skip auth entirely
  if (isPublicRoute(pathname)) {
    return NextResponse.next();
  }

  // Internal API routes - secured by X-Internal-Secret header, not session
  // These are called by the MCP server, not by browsers
  if (isInternalApiRoute(pathname)) {
    return NextResponse.next();
  }

  // Public API routes - let the route handler return 401/403 instead of redirecting
  if (isPublicApiRoute(pathname)) {
    return NextResponse.next();
  }

  // Protected routes - check for valid session
  try {
    const session = await auth0.getSession(request);
    
    if (!session) {
      // No session - redirect to login
      return NextResponse.redirect(new URL("/auth/login", request.url));
    }

    // Valid session - allow through
    return NextResponse.next();
  } catch (error) {
    console.error("Session check error:", error);
    // Invalid session cookie - clear it and redirect to home
    const response = NextResponse.redirect(new URL("/", request.url));
    response.cookies.set("appSession", "", { maxAge: 0 });
    return response;
  }
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)",
  ],
};
