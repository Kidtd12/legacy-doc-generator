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
  if (isAuthPage && hasSessionCookie) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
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
    "/login",
    "/register",
  ],
};
