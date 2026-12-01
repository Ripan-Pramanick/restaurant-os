export interface RateLimitDecision {
  allowed: boolean;
  remaining: number;
  resetAtMs: number;
}

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

/**
 * In-memory sliding-window rate limiter for API routes and public QR endpoints.
 * Prevents order flooding, QR brute-forcing, and duplicate burst submissions.
 */
export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
  nowMs?: number;
}): RateLimitDecision {
  const now = params.nowMs ?? Date.now();
  const windowStart = now - params.windowMs;

  const entry = buckets.get(params.key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => ts > windowStart);

  if (entry.timestamps.length >= params.limit) {
    const oldest = entry.timestamps[0] ?? now;
    buckets.set(params.key, entry);
    return {
      allowed: false,
      remaining: 0,
      resetAtMs: oldest + params.windowMs,
    };
  }

  entry.timestamps.push(now);
  buckets.set(params.key, entry);

  return {
    allowed: true,
    remaining: Math.max(0, params.limit - entry.timestamps.length),
    resetAtMs: now + params.windowMs,
  };
}

export function resetRateLimitBuckets(): void {
  buckets.clear();
}