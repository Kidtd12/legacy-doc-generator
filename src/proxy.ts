import { NextResponse } from "next/server";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || "ldg_session";
const PROTECTED_PREFIXES = [
  "/dashboard",
  "/projects",
  "/documentation",
  "/analysis-history",
  "/exports",
  "/settings",
  "/admin",
];
const AUTH_PAGES = ["/login", "/register"];

/**
 * Next.js 16 Proxy: performs lightweight, optimistic cookie-presence redirects only.
 * Actual session validation against MySQL happens inside Server Components and Route Handlers.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSessionCookie = request.cookies.has(SESSION_COOKIE_NAME);

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
  if (isProtected && !hasSessionCookie) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  const isAuthPage = AUTH_PAGES.includes(pathname);
  if (isAuthPage) {
    // Never blindly redirect /login or /register to /dashboard based only on cookie presence:
    // if the cookie is stale, expired, or deactivated in MySQL, doing so causes an infinite 307 loop
    // (/dashboard -> /login -> /dashboard). If redirected here with ?expired=1, clear the stale cookie.
    if (request.nextUrl.searchParams.get("expired") === "1" && hasSessionCookie) {
      const response = NextResponse.next();
      response.cookies.set(SESSION_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
      return response;
    }
    return NextResponse.next();
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dashboard/:path*",
    "/projects/:path*",
    "/documentation/:path*",
    "/analysis-history/:path*",
    "/exports/:path*",
    "/settings/:path*",
    "/admin",
    "/admin/:path*",
    "/login",
    "/register",
  ],
};
