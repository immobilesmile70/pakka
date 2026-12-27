import { createHash } from "node:crypto";
import { hasRedisConfig, redisCmd } from "./room-store";

export type RateTier = "poll" | "room" | "ai" | "media" | "default";

type WindowRule = {
  name: string;
  windowSeconds: number;
  deviceMax: number;
  ipMax: number;
};

/**
 * Generous quotas designed so multiple judges/testers sharing a conference
 * Wi-Fi NAT work seamlessly while automated quota-draining attacks are stopped.
 */
const TIER_RULES: Record<RateTier, WindowRule[]> = {
  poll: [
    { name: "m", windowSeconds: 60, deviceMax: 240, ipMax: 1000 },
    { name: "h", windowSeconds: 3600, deviceMax: 3600, ipMax: 14000 },
  ],
  room: [
    { name: "m", windowSeconds: 60, deviceMax: 90, ipMax: 360 },
    { name: "h", windowSeconds: 3600, deviceMax: 800, ipMax: 3200 },
  ],
  ai: [
    { name: "m", windowSeconds: 60, deviceMax: 45, ipMax: 180 },
    { name: "h", windowSeconds: 3600, deviceMax: 300, ipMax: 1200 },
    { name: "d", windowSeconds: 86400, deviceMax: 1200, ipMax: 4500 },
  ],
  media: [
    { name: "m", windowSeconds: 60, deviceMax: 25, ipMax: 100 },
    { name: "h", windowSeconds: 3600, deviceMax: 150, ipMax: 600 },
    { name: "d", windowSeconds: 86400, deviceMax: 450, ipMax: 1800 },
  ],
  default: [
    { name: "m", windowSeconds: 60, deviceMax: 120, ipMax: 480 },
    { name: "h", windowSeconds: 3600, deviceMax: 1200, ipMax: 4800 },
  ],
};

export type RateLimitResult = {
  allowed: boolean;
  limit: number;
  remaining: number;
  resetAt: number; // epoch seconds
  retryAfterSeconds: number;
  scope?: "device" | "ip";
};

const memBuckets = new Map<string, { count: number; until: number }>();
const MAX_MEM_BUCKETS = 4000;

function salt(): string {
  return (
    process.env.PAKKA_ROOM_SECRET?.trim() ||
    process.env.SARVAM_API_KEY?.trim() ||
    "pakka-local-rl-salt"
  );
}

function hashId(value: string): string {
  return createHash("sha256")
    .update(salt() + ":" + value)
    .digest("hex")
    .slice(0, 20);
}

export function extractClientIp(req: Request): string {
  const vercel = req.headers.get("x-vercel-forwarded-for");
  if (vercel) {
    const first = vercel.split(",")[0]?.trim();
    if (first) return first;
  }
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "local";
}

/**
 * Privacy-preserving device fingerprint hash combining an optional opaque
 * client device token (x-pakka-device) with standard browser request signals.
 * Raw IPs and user agents are never stored or logged.
 */
export function extractDeviceFingerprint(req: Request): string {
  const rawDevice = req.headers.get("x-pakka-device")?.trim() || "";
  const validDevice = /^[a-zA-Z0-9_-]{8,80}$/.test(rawDevice)
    ? rawDevice
    : "";
  const ua = req.headers.get("user-agent") || "";
  const lang = req.headers.get("accept-language") || "";
  const chUa = req.headers.get("sec-ch-ua") || "";
  const chPlatform = req.headers.get("sec-ch-ua-platform") || "";
  const chMobile = req.headers.get("sec-ch-ua-mobile") || "";
  return hashId([validDevice, ua, lang, chUa, chPlatform, chMobile].join("|"));
}

function memHit(key: string, max: number, windowSeconds: number) {
  const now = Date.now();
  if (memBuckets.size > MAX_MEM_BUCKETS) {
    for (const [k, v] of memBuckets) {
      if (v.until <= now) memBuckets.delete(k);
    }
    if (memBuckets.size > MAX_MEM_BUCKETS) {
      memBuckets.clear();
    }
  }
  const existing = memBuckets.get(key);
  if (!existing || existing.until <= now) {
    const until = now + windowSeconds * 1000;
    memBuckets.set(key, { count: 1, until });
    return { count: 1, ttlMs: windowSeconds * 1000, allowed: 1 <= max };
  }
  existing.count += 1;
  return {
    count: existing.count,
    ttlMs: Math.max(1000, existing.until - now),
    allowed: existing.count <= max,
  };
}

async function redisHit(key: string, max: number, windowSeconds: number) {
  const ttlMs = windowSeconds * 1000;
  const raw = (await redisCmd(
    [
      "EVAL",
      "local c = redis.call('INCR', KEYS[1]) if c == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end local t = redis.call('PTTL', KEYS[1]) if t < 0 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) t = tonumber(ARGV[1]) end return {c, t}",
      1,
      key,
      ttlMs,
    ],
    2500,
  )) as [number, number] | undefined;

  if (!Array.isArray(raw) || raw.length < 2) {
    return memHit(key, max, windowSeconds);
  }
  const count = Number(raw[0]) || 1;
  const remMs = Math.max(1000, Number(raw[1]) || ttlMs);
  return { count, ttlMs: remMs, allowed: count <= max };
}

export async function checkRateLimit(
  req: Request,
  options: {
    tier: RateTier;
    scopeKey?: string;
    devicePerMin?: number;
    ipPerMin?: number;
  },
): Promise<RateLimitResult> {
  const ipHash = hashId(extractClientIp(req));
  const deviceFp = extractDeviceFingerprint(req);
  const pathKey = options.scopeKey || new URL(req.url).pathname;
  const useRedis = hasRedisConfig();

  const rules = TIER_RULES[options.tier].map((rule) => {
    if (rule.name === "m") {
      return {
        ...rule,
        deviceMax: options.devicePerMin ?? rule.deviceMax,
        ipMax: options.ipPerMin ?? rule.ipMax,
      };
    }
    return rule;
  });

  // Track tightest remaining quota for response headers.
  let tightest: RateLimitResult = {
    allowed: true,
    limit: rules[0].deviceMax,
    remaining: rules[0].deviceMax,
    resetAt: Math.ceil((Date.now() + rules[0].windowSeconds * 1000) / 1000),
    retryAfterSeconds: 0,
  };

  const checks = rules.flatMap((rule) => [
    {
      scope: "device" as const,
      key: `pakka:rl:${options.tier}:${rule.name}:d:${deviceFp}:${ipHash}:${pathKey}`,
      max: rule.deviceMax,
      windowSeconds: rule.windowSeconds,
    },
    {
      scope: "ip" as const,
      key: `pakka:rl:${options.tier}:${rule.name}:i:${ipHash}:${pathKey}`,
      max: rule.ipMax,
      windowSeconds: rule.windowSeconds,
    },
  ]);

  for (const check of checks) {
    let hit: { count: number; ttlMs: number; allowed: boolean };
    if (useRedis) {
      try {
        hit = await redisHit(check.key, check.max, check.windowSeconds);
      } catch {
        // Fail-open to in-memory limiter if Redis hiccups so judges aren't locked out.
        hit = memHit(check.key, check.max, check.windowSeconds);
      }
    } else {
      hit = memHit(check.key, check.max, check.windowSeconds);
    }

    const remaining = Math.max(0, check.max - hit.count);
    const resetAt = Math.ceil((Date.now() + hit.ttlMs) / 1000);
    const retryAfterSeconds = Math.max(1, Math.ceil(hit.ttlMs / 1000));

    if (!hit.allowed) {
      return {
        allowed: false,
        limit: check.max,
        remaining: 0,
        resetAt,
        retryAfterSeconds,
        scope: check.scope,
      };
    }

    if (check.scope === "device" && remaining < tightest.remaining) {
      tightest = {
        allowed: true,
        limit: check.max,
        remaining,
        resetAt,
        retryAfterSeconds: 0,
      };
    }
  }

  return tightest;
}

export function rateLimitHeaders(result: RateLimitResult): Record<string, string> {
  const headers: Record<string, string> = {
    "X-RateLimit-Limit": String(result.limit),
    "X-RateLimit-Remaining": String(result.remaining),
    "X-RateLimit-Reset": String(result.resetAt),
  };
  if (!result.allowed) {
    headers["Retry-After"] = String(result.retryAfterSeconds);
  }
  return headers;
}
