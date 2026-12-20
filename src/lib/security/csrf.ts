import { AppError } from "@/lib/errors";

/**
 * Verifies Origin/Referer matches the request host for state-changing API calls
 * (defense-in-depth alongside SameSite=Lax session cookies).
 * Requests without Origin or Referer (e.g. direct server-to-server or curl tests) are allowed.
 */
export function enforceSameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const originHeader = request.headers.get("origin");
  const refererHeader = request.headers.get("referer");
  const rawSource = originHeader || refererHeader;
  if (!rawSource) return;

  const expectedHost = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    ?.trim()
    .toLowerCase();

  if (!expectedHost) return;

  let sourceHost = "";
  try {
    sourceHost = new URL(rawSource).host.toLowerCase();
  } catch {
    throw new AppError("Invalid request origin.", 403, "CSRF_ORIGIN_INVALID");
  }

  if (sourceHost !== expectedHost) {
    throw new AppError(
      "Cross-origin state-changing request rejected.",
      403,
      "CSRF_ORIGIN_MISMATCH"
    );
  }
}
