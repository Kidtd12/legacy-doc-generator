import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppError } from "@/lib/errors";
import { getServerEnv } from "@/lib/env";
import { getActiveSessionFromCookie, hashSessionToken } from "@/lib/auth/session";
import {
  findActiveSessionByTokenHash,
  type AuthenticatedSession,
} from "@/lib/db/repositories/sessions";
import type { PublicUser } from "@/types/domain";

/**
 * Memoized per-request session lookup against MySQL.
 * Safe to call multiple times in a Server Component render tree.
 */
export const getCurrentSession = cache(async (): Promise<AuthenticatedSession | null> => {
  // Read cookie outside try/catch so Next.js dynamic rendering signals are never swallowed.
  const env = getServerEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    return await findActiveSessionByTokenHash(hashSessionToken(token));
  } catch (error) {
    // Allow pages to render gracefully if MySQL is temporarily unreachable.
    console.error("[Auth DAL] Failed to read session:", error);
    return null;
  }
});

export const getCurrentUser = cache(async (): Promise<PublicUser | null> => {
  const session = await getCurrentSession();
  return session?.user ?? null;
});

/**
 * For protected Server Components (redirects to /login if unauthenticated).
 */
export async function requirePageUser(): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login?expired=1");
  }
  return user;
}

/**
 * For protected Route Handlers (throws 401 AppError if unauthenticated).
 */
export async function requireApiSession(): Promise<AuthenticatedSession> {
  const session = await getActiveSessionFromCookie();
  if (!session) {
    throw new AppError("Authentication required. Please sign in.", 401, "UNAUTHORIZED");
  }
  return session;
}

/**
 * For admin-only Server Components.
 * Redirects unauthenticated visitors to /login and non-admin users to /dashboard.
 */
export async function requirePageAdmin(): Promise<PublicUser> {
  const user = await requirePageUser();
  if (user.role !== "admin") {
    redirect("/dashboard?error=admin_required");
  }
  return user;
}

/**
 * For admin-only Route Handlers.
 * Throws 401 if unauthenticated, 403 if authenticated but not an administrator.
 */
export async function requireApiAdmin(): Promise<AuthenticatedSession> {
  const session = await requireApiSession();
  if (session.user.role !== "admin") {
    throw new AppError("Administrator privileges are required.", 403, "FORBIDDEN");
  }
  return session;
}
