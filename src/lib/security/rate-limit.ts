import { AppError } from "@/lib/errors";

interface RateBucket {
  timestamps: number[];
}

const buckets = new Map<string, RateBucket>();
const MAX_BUCKETS = 5000;
let lastPrune = Date.now();

export interface RateLimitConfig {
  /** Logical endpoint bucket name (e.g. "auth:login", "exports:create"). */
  name: string;
  /** Maximum requests permitted inside windowMs. */
  limit: number;
  /** Sliding window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

function pruneBuckets(now: number, maxWindowMs: number): void {
  if (now - lastPrune < 60_000 && buckets.size < MAX_BUCKETS) return;
  lastPrune = now;
  const cutoff = now - maxWindowMs;
  for (const [key, bucket] of buckets) {
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);
    if (bucket.timestamps.length === 0) {
      buckets.delete(key);
    }
  }
  if (buckets.size > MAX_BUCKETS) {
    const excess = buckets.size - MAX_BUCKETS;
    let removed = 0;
    for (const key of buckets.keys()) {
      buckets.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export function extractClientKey(request: Request, userId?: number | null): string {
  if (userId) return `u:${userId}`;
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return `ip:${first}`;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return `ip:${realIp}`;
  return "ip:local";
}

export function checkRateLimit(
  request: Request,
  config: RateLimitConfig,
  userId?: number | null
): RateLimitResult {
  const now = Date.now();
  pruneBuckets(now, Math.max(config.windowMs, 10 * 60_000));

  const clientKey = extractClientKey(request, userId);
  const key = `${config.name}:${clientKey}`;
  const windowStart = now - config.windowMs;

  const existing = buckets.get(key);
  const recent = existing ? existing.timestamps.filter((t) => t > windowStart) : [];

  if (recent.length >= config.limit) {
    const oldestInWindow = recent[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldestInWindow + config.windowMs - now) / 1000));
    buckets.set(key, { timestamps: recent });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  recent.push(now);
  buckets.set(key, { timestamps: recent });
  return {
    allowed: true,
    remaining: Math.max(0, config.limit - recent.length),
    retryAfterSeconds: 0,
  };
}

export function enforceRateLimit(
  request: Request,
  config: RateLimitConfig,
  userId?: number | null
): void {
  const result = checkRateLimit(request, config, userId);
  if (!result.allowed) {
    throw new AppError(
      `Too many requests. Please wait ${result.retryAfterSeconds} second(s) and try again.`,
      429,
      "RATE_LIMITED"
    );
  }
}

export function __resetRateLimitBucketsForTests(): void {
  buckets.clear();
}
