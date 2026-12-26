import {
  openSync,
  closeSync,
  unlinkSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";
import { Problem } from "./api";

const ROOM_TTL_SECONDS = 60 * 60 * 24; // 24 hours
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

function redisConfig() {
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

export function persistentRoomMode(): "redis" | "file" | "sealed-only" {
  if (redisConfig()) return "redis";
  // On Vercel serverless without Redis/KV, local disk is ephemeral across instances.
  // Be honest and advertise stateless sealed-link mode instead of a flaky RAM map.
  if (process.env.VERCEL && !process.env.PAKKA_ROOM_STORE_PATH) {
    return "sealed-only";
  }
  return "file";
}

function readLocalStore(): Record<string, StoredRecord> {
  const path = localStorePath();
  if (!existsSync(/*turbopackIgnore: true*/ path)) return {};
  try {
    const raw = JSON.parse(
      readFileSync(/*turbopackIgnore: true*/ path, "utf8"),
    ) as Record<string, StoredRecord>;
    const now = Date.now();
    const cleaned: Record<string, StoredRecord> = {};
    for (const [k, v] of Object.entries(raw)) {
      if (v && typeof v.value === "string" && v.expiresAt > now) cleaned[k] = v;
    }
    return cleaned;
  } catch {
    return {};
  }
}

function writeLocalStore(data: Record<string, StoredRecord>) {
  const path = localStorePath();
  const dir = dirname(path);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  const tmp = path + ".tmp." + process.pid;
  writeFileSync(tmp, JSON.stringify(data), "utf8");
  renameSync(tmp, path);
}

async function redisCmd(args: (string | number)[]) {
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
    signal: AbortSignal.timeout(8000),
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
    const store = readLocalStore();
    return store[key]?.value ?? null;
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
    withLocalLock(() => {
      const store = readLocalStore();
      store[key] = { value, expiresAt: Date.now() + ttlSeconds * 1000 };
      writeLocalStore(store);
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
) {
  if (persistentRoomMode() === "redis") {
    const result = await redisCmd([
      "EVAL",
      "if (redis.call('GET',KEYS[1]) or '') ~= ARGV[1] then return 0 end redis.call('SET',KEYS[1],ARGV[2],'EX',ARGV[3]) return 1",
      1,
      "pakka:room:" + key,
      previous ?? "",
      value,
      ROOM_TTL_SECONDS,
    ]);
    return result === 1;
  }
  if (persistentRoomMode() !== "file")
    throw new Problem("Room storage unavailable.", 503);
  return withLocalLock(() => {
    const store = readLocalStore();
    if ((store[key]?.value ?? null) !== previous) return false;
    store[key] = { value, expiresAt: Date.now() + ROOM_TTL_SECONDS * 1000 };
    writeLocalStore(store);
    return true;
  });
}

function withLocalLock<T>(operation: () => T): T {
  const path = localStorePath() + ".lock";
  mkdirSync(dirname(path), { recursive: true });
  let fd;
  try {
    fd = openSync(path, "wx");
  } catch {
    throw new Problem("Room storage is busy. Please retry.", 409);
  }
  try {
    return operation();
  } finally {
    closeSync(fd);
    unlinkSync(path);
  }
}

export async function roomStoreDelete(key: string): Promise<void> {
  const mode = persistentRoomMode();
  if (mode === "redis") {
    await redisCmd(["DEL", "pakka:room:" + key]);
    return;
  }
  if (mode === "file") {
    withLocalLock(() => {
      const store = readLocalStore();
      delete store[key];
      writeLocalStore(store);
    });
  }
}
