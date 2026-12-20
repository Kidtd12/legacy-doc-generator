import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { getServerEnv } from "@/lib/env";
import {
  createSessionRecord,
  deleteSessionByTokenHash,
  findActiveSessionByTokenHash,
  type AuthenticatedSession,
} from "@/lib/db/repositories/sessions";

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

function getCookieOptions(expiresAt: Date) {
  const env = getServerEnv();
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: env.NODE_ENV === "production",
    path: "/",
    expires: expiresAt,
  };
}

export async function createSession(userId: number): Promise<void> {
  const env = getServerEnv();
  const token = generateSessionToken();
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + env.SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  const headerStore = await headers();
  const forwardedFor = headerStore.get("x-forwarded-for");
  const ipAddress = forwardedFor ? forwardedFor.split(",")[0].trim() : null;
  const userAgent = headerStore.get("user-agent");

  await createSessionRecord({
    userId,
    tokenHash,
    expiresAt,
    ipAddress,
    userAgent,
  });

  const cookieStore = await cookies();
  cookieStore.set(env.SESSION_COOKIE_NAME, token, getCookieOptions(expiresAt));
}

export async function getActiveSessionFromCookie(): Promise<AuthenticatedSession | null> {
  const env = getServerEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const tokenHash = hashSessionToken(token);
  return findActiveSessionByTokenHash(tokenHash);
}

export async function destroyCurrentSession(): Promise<void> {
  const env = getServerEnv();
  const cookieStore = await cookies();
  const token = cookieStore.get(env.SESSION_COOKIE_NAME)?.value;

  if (token) {
    const tokenHash = hashSessionToken(token);
    await deleteSessionByTokenHash(tokenHash);
  }

  cookieStore.set(env.SESSION_COOKIE_NAME, "", {
    ...getCookieOptions(new Date(0)),
    maxAge: 0,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const env = getServerEnv();
  const cookieStore = await cookies();
  cookieStore.set(env.SESSION_COOKIE_NAME, "", {
    ...getCookieOptions(new Date(0)),
    maxAge: 0,
  });
}
