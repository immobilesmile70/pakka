import {
  openSync,
  closeSync,
  unlinkSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { randomUUID } from "node:crypto";
import { dirname, join, resolve } from "node:path";
import { Problem } from "./api";

export const ROOM_TTL_SECONDS = 60 * 60 * 24; // 24 hours active
export const ROOM_TTL_UNJOINED_SECONDS = 60 * 60 * 6; // 6 hours if Seat B never joined
export const ROOM_TTL_CONFIRMED_SECONDS = 60 * 60 * 6; // 6 hours after both confirm
export const ROOM_MAX_LIFETIME_MS = 1000 * 60 * 60 * 72; // 72h absolute cap

const LOCK_TTL_MS = 12_000;
const STALE_FILE_LOCK_MS = 12_000;
const STALE_TMP_MS = 60_000;
const COMPARE_LOCK_TTL_SECONDS = 90;
const CLEANUP_INTERVAL_SECONDS = 600; // at most once every 10 minutes across instances

function localStorePath() {
  return resolve(
    /*turbopackIgnore: true*/ process.env.PAKKA_ROOM_STORE_PATH ||
      ".local/rooms.json",
  );
}

export type StoredRecord = {
  value: string;
  expiresAt: number;
};

export function redisConfig() {
  const url = (
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL ||
    ""
  )
    .trim()
    .replace(/\/+$/, "");
  const token = (
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN ||
    ""
  ).trim();
  if (!url || !token || !url.startsWith("https://")) return null;
  return { url, token };
}

export function hasRedisConfig(): boolean {
  return !!redisConfig();
}

export function persistentRoomMode(): "redis" | "file" | "sealed-only" {
  if (redisConfig()) return "redis";
  // On Vercel serverless without Redis/KV, local disk is ephemeral across instances.
  // Be honest and advertise stateless sealed-link mode instead of a flaky RAM map.
  if (process.env.VERCEL && !process.env.PAKKA_ROOM_STORE_PATH) {
    return "sealed-only";
  }
  return "file";
}

function readLocalStoreRaw(): {
  data: Record<string, StoredRecord>;
  pruned: boolean;
} {
  const path = localStorePath();
  if (!existsSync(/*turbopackIgnore: true*/ path)) {
    return { data: {}, pruned: false };
  }
  try {
    const raw = JSON.parse(
      readFileSync(/*turbopackIgnore: true*/ path, "utf8"),
    ) as Record<string, StoredRecord>;
    const now = Date.now();
    const cleaned: Record<string, StoredRecord> = {};
    let pruned = false;
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v.value === "string" && v.expiresAt > now) {
        cleaned[k] = v;
      } else {
        pruned = true;
      }
    }
    return { data: cleaned, pruned };
  } catch {
    return { data: {}, pruned: false };
  }
}

function writeLocalStore(data: Record<string, StoredRecord>) {
  const path = localStorePath();
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const tmp = path + ".tmp." + process.pid + "." + Date.now();
  writeFileSync(tmp, JSON.stringify(data), "utf8");
  renameSync(tmp, path);
}

function cleanStaleLocalTmpFiles() {
  const path = localStorePath();
  const dir = dirname(path);
  if (!existsSync(dir)) return;
  const base = path.split(/[/\\]/).pop() || "rooms.json";
  const now = Date.now();
  try {
    for (const entry of readdirSync(dir)) {
      if (entry.startsWith(base + ".tmp.")) {
        const full = join(dir, entry);
        try {
          if (now - statSync(full).mtimeMs > STALE_TMP_MS) {
            unlinkSync(full);
          }
        } catch {
          // ignore concurrent cleanup
        }
      }
    }
  } catch {
    // ignore
  }
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export async function redisCmd(
  args: (string | number)[],
  timeoutMs = 8000,
): Promise<unknown> {
  const cfg = redisConfig();
  if (!cfg) throw new Problem("Shared room storage is not configured.", 503);
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(args),
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok)
    throw new Problem(
      "Shared room storage is temporarily unavailable. Please retry.",
      503,
    );
  const body = (await res.json()) as { result?: unknown; error?: string };
  if (body.error)
    throw new Problem(
      "Shared room storage returned an error. Please retry.",
      502,
    );
  return body.result;
}

export async function roomStoreGet(key: string): Promise<string | null> {
  const mode = persistentRoomMode();
  if (mode === "redis") {
    const result = await redisCmd(["GET", "pakka:room:" + key]);
    return typeof result === "string" ? result : null;
  }
  if (mode === "file") {
    const { data, pruned } = readLocalStoreRaw();
    if (pruned) {
      // Persist pruning so expired records don't sit on disk forever.
      try {
        await withLocalLockAsync(() => {
          writeLocalStore(data);
        });
      } catch {
        // non-fatal during read
      }
    }
    return data[key]?.value ?? null;
  }
  return null;
}

export async function roomStoreSet(
  key: string,
  value: string,
  ttlSeconds = ROOM_TTL_SECONDS,
): Promise<void> {
  const mode = persistentRoomMode();
  if (mode === "redis") {
    await redisCmd(["SET", "pakka:room:" + key, value, "EX", ttlSeconds]);
    return;
  }
  if (mode === "file") {
    await withLocalLockAsync(() => {
      const { data } = readLocalStoreRaw();
      data[key] = { value, expiresAt: Date.now() + ttlSeconds * 1000 };
      writeLocalStore(data);
    });
    return;
  }
  throw new Error("Persistent room storage is not configured");
}

// Never overwrite a competing mutation, even if both requests saw the same version.
export async function compareAndSetRoom(
  key: string,
  previous: string | null,
  value: string,
  ttlSeconds = ROOM_TTL_SECONDS,
) {
  const mode = persistentRoomMode();
  if (mode === "redis") {
    const result = await redisCmd([
      "EVAL",
      "if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) return 1",
      1,
      "pakka:room:" + key,
      previous ?? "",
      value,
      ttlSeconds,
    ]);
    return result === 1;
  }
  if (mode !== "file") throw new Problem("Room storage unavailable.", 503);
  return withLocalLockAsync(() => {
    const { data } = readLocalStoreRaw();
    if ((data[key]?.value ?? null) !== previous) return false;
    data[key] = { value, expiresAt: Date.now() + ttlSeconds * 1000 };
    writeLocalStore(data);
    return true;
  });
}

function tryOpenLockFile(path: string): number | null {
  try {
    return openSync(path, "wx");
  } catch {
    // Reap stale lock files left behind by crashed processes.
    try {
      const st = statSync(path);
      if (Date.now() - st.mtimeMs > STALE_FILE_LOCK_MS) {
        unlinkSync(path);
        return openSync(path, "wx");
      }
    } catch {
      // lost race or lock deleted
    }
    return null;
  }
}

async function withLocalLockAsync<T>(
  operation: () => T | Promise<T>,
  lockSuffix = ".lock",
  maxAttempts = 25,
): Promise<T> {
  const path = localStorePath() + lockSuffix;
  mkdirSync(dirname(path), { recursive: true });
  let fd: number | null = null;
  for (let i = 0; i < maxAttempts; i++) {
    fd = tryOpenLockFile(path);
    if (fd !== null) break;
    await sleep(15 + Math.floor(Math.random() * 35));
  }
  if (fd === null) {
    throw new Problem("Room storage is busy. Please retry.", 409);
  }
  try {
    return await operation();
  } finally {
    try {
      closeSync(fd);
    } catch {
      // ignore
    }
    try {
      unlinkSync(path);
    } catch {
      // ignore
    }
  }
}

/**
 * Distributed per-room mutation lock backed by Redis (SET NX PX + Lua release)
 * on serverless deployments, with stale-lock-reaping file mutex locally.
 * Serializes simultaneous mediator requests deterministically so conflicting
 * updates are resolved cleanly without silent overwrites or lost updates.
 */
export async function withRoomLock<T>(
  roomId: string,
  operation: () => Promise<T>,
): Promise<T> {
  const mode = persistentRoomMode();
  if (mode === "redis") {
    const lockKey = "pakka:lock:" + roomId;
    const owner = randomUUID();
    let acquired = false;
    for (let attempt = 0; attempt < 16; attempt++) {
      const res = await redisCmd([
        "SET",
        lockKey,
        owner,
        "NX",
        "PX",
        LOCK_TTL_MS,
      ]);
      if (res === "OK") {
        acquired = true;
        break;
      }
      await sleep(55 + Math.floor(Math.random() * 95));
    }
    if (!acquired) {
      throw new Problem(
        "The other participant is updating this room right now. Please retry in a moment.",
        409,
      );
    }
    try {
      return await operation();
    } finally {
      await redisCmd([
        "EVAL",
        "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",
        1,
        lockKey,
        owner,
      ]).catch(() => {});
    }
  }
  if (mode === "file") {
    return withLocalLockAsync(operation, `.room.${roomId}.lock`, 30);
  }
  throw new Problem("Room storage unavailable.", 503);
}

/**
 * Prevents both seats from triggering duplicate expensive compare LLM calls
 * at the exact same moment.
 */
export async function acquireCompareLock(roomId: string): Promise<string | null> {
  const mode = persistentRoomMode();
  const owner = randomUUID();
  if (mode === "redis") {
    const res = await redisCmd([
      "SET",
      "pakka:cmp:" + roomId,
      owner,
      "NX",
      "EX",
      COMPARE_LOCK_TTL_SECONDS,
    ]);
    return res === "OK" ? owner : null;
  }
  if (mode === "file") {
    const path = localStorePath() + `.cmp.${roomId}.lock`;
    mkdirSync(dirname(path), { recursive: true });
    try {
      if (existsSync(path)) {
        const age = Date.now() - statSync(path).mtimeMs;
        if (age > COMPARE_LOCK_TTL_SECONDS * 1000) unlinkSync(path);
      }
      const fd = openSync(path, "wx");
      closeSync(fd);
      writeFileSync(path, owner, "utf8");
      return owner;
    } catch {
      return null;
    }
  }
  return owner;
}

export async function releaseCompareLock(
  roomId: string,
  owner: string | null,
): Promise<void> {
  if (!owner) return;
  const mode = persistentRoomMode();
  if (mode === "redis") {
    await redisCmd([
      "EVAL",
      "if redis.call('GET',KEYS[1]) == ARGV[1] then return redis.call('DEL',KEYS[1]) else return 0 end",
      1,
      "pakka:cmp:" + roomId,
      owner,
    ]).catch(() => {});
    return;
  }
  if (mode === "file") {
    const path = localStorePath() + `.cmp.${roomId}.lock`;
    try {
      if (existsSync(path) && readFileSync(path, "utf8") === owner) {
        unlinkSync(path);
      }
    } catch {
      // ignore
    }
  }
}

export async function roomStoreDelete(key: string): Promise<void> {
  const mode = persistentRoomMode();
  if (mode === "redis") {
    await redisCmd([
      "DEL",
      "pakka:room:" + key,
      "pakka:lock:" + key,
      "pakka:cmp:" + key,
    ]);
    return;
  }
  if (mode === "file") {
    await withLocalLockAsync(() => {
      const { data } = readLocalStoreRaw();
      delete data[key];
      writeLocalStore(data);
    });
    for (const suffix of [`.room.${key}.lock`, `.cmp.${key}.lock`]) {
      try {
        const p = localStorePath() + suffix;
        if (existsSync(p)) unlinkSync(p);
      } catch {
        // ignore
      }
    }
  }
}

/**
 * Opportunistic, rate-limited stale-room sweep.
 * - On Redis: at most once per 10 min across all serverless instances, scans a
 *   small batch of rooms, restores TTL on any key missing an expiration, and
 *   deletes rooms past expiresAt or the 72h absolute lifetime cap.
 * - On local file store: prunes expired records and stale temp/lock files.
 */
export async function cleanupStaleRooms(): Promise<{ cleaned: number }> {
  const mode = persistentRoomMode();
  const now = Date.now();
  let cleaned = 0;

  if (mode === "file") {
    cleanStaleLocalTmpFiles();
    try {
      await withLocalLockAsync(() => {
        const { data, pruned } = readLocalStoreRaw();
        if (pruned) {
          writeLocalStore(data);
          cleaned++;
        }
      });
    } catch {
      // non-fatal
    }
    return { cleaned };
  }

  if (mode !== "redis") return { cleaned: 0 };

  try {
    // Only one serverless instance runs the sweep per interval.
    const gate = await redisCmd(
      ["SET", "pakka:cleanup:last", "1", "NX", "EX", CLEANUP_INTERVAL_SECONDS],
      3000,
    );
    if (gate !== "OK") return { cleaned: 0 };

    const scanRes = (await redisCmd(
      ["SCAN", "0", "MATCH", "pakka:room:*", "COUNT", 30],
      4000,
    )) as [string, string[]] | undefined;
    const keys = Array.isArray(scanRes) && Array.isArray(scanRes[1]) ? scanRes[1] : [];

    for (const fullKey of keys.slice(0, 25)) {
      const id = fullKey.replace(/^pakka:room:/, "");
      const [rawVal, ttlVal] = await Promise.all([
        redisCmd(["GET", fullKey], 3000),
        redisCmd(["TTL", fullKey], 3000),
      ]);
      if (typeof rawVal !== "string") continue;

      let shouldDelete = false;
      try {
        const parsed = JSON.parse(rawVal) as {
          createdAt?: string;
          expiresAt?: string;
          lastActivityAt?: string;
          tokenHashB?: string | null;
          phase?: string;
        };
        const createdMs = parsed.createdAt ? Date.parse(parsed.createdAt) : NaN;
        const expiresMs = parsed.expiresAt ? Date.parse(parsed.expiresAt) : NaN;
        const activeMs = parsed.lastActivityAt
          ? Date.parse(parsed.lastActivityAt)
          : createdMs;

        if (Number.isFinite(expiresMs) && expiresMs <= now) {
          shouldDelete = true;
        } else if (
          Number.isFinite(createdMs) &&
          now - createdMs >= ROOM_MAX_LIFETIME_MS
        ) {
          shouldDelete = true;
        } else if (
          !parsed.tokenHashB &&
          Number.isFinite(activeMs) &&
          now - activeMs >= ROOM_TTL_UNJOINED_SECONDS * 1000
        ) {
          shouldDelete = true;
        } else if (
          parsed.phase === "confirmed" &&
          Number.isFinite(activeMs) &&
          now - activeMs >= ROOM_TTL_CONFIRMED_SECONDS * 1000
        ) {
          shouldDelete = true;
        }
      } catch {
        // Corrupt record
        shouldDelete = true;
      }

      if (shouldDelete) {
        await roomStoreDelete(id);
        cleaned++;
      } else if (typeof ttlVal === "number" && ttlVal === -1) {
        // Defensive safeguard: no room key may ever persist without a TTL.
        await redisCmd(["EXPIRE", fullKey, ROOM_TTL_SECONDS], 3000);
      }
    }
  } catch {
    // Cleanup is best-effort and must never break user traffic.
  }
  return { cleaned };
}
