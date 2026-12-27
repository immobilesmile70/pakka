import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import { z } from "zod";
import { Problem } from "./api";
import { languageIds, type Language } from "./languages";
import type { Comparison } from "./compare";
import type { Row } from "./summary";
import type { ReceiptChange } from "./receipt";
import { canAutoAccept } from "./summary";
import {
  cleanupStaleRooms,
  compareAndSetRoom,
  persistentRoomMode,
  ROOM_MAX_LIFETIME_MS,
  ROOM_TTL_CONFIRMED_SECONDS,
  ROOM_TTL_SECONDS,
  ROOM_TTL_UNJOINED_SECONDS,
  roomStoreDelete,
  roomStoreGet,
  withRoomLock,
} from "./room-store";

export type Role = "a" | "b";

export type LockedSubmission = {
  text: string;
  language: Language;
  evidenceNote?: string;
  lockedAt: string;
};

import { normalizeProposal, type Proposal } from "./resolution";

export type RoomEvent = {
  type:
    | "proposal_sent"
    | "counteroffer_sent"
    | "proposal_accepted"
    | "proposal_withdrawn"
    | "proposal_declined"
    | "term_added"
    | "notes_reviewed";
  by: Role;
  proposalId?: string;
  index?: number;
  topic?: string;
  value?: string;
  version: number;
  at: string;
  idempotencyKey?: string;
};

export type ProcessedMutation = {
  key: string;
  action: string;
  version: number;
  outcome: string;
};

export type ConflictNote = {
  at: string;
  competingBy: Role;
  competingValue: string;
  winnerBy: Role;
  winnerValue: string;
  index: number;
  topic: string;
  resolved: "converged" | "winner_kept";
};

export type RoomState = {
  revision?: number;
  proposal?: Proposal | null;
  lastEvent?: RoomEvent | null;
  recentConflict?: ConflictNote | null;
  processedMutations?: ProcessedMutation[];
  lastActivityAt?: string;
  expiresAt?: string;
  id: string;
  label: string;
  createdAt: string;
  version: number;
  phase: "collecting" | "ready_to_compare" | "reviewing" | "confirmed";
  tokenHashA: string;
  tokenHashB: string | null;
  submissionA: LockedSubmission | null;
  submissionB: LockedSubmission | null;
  comparison: Comparison | null;
  rows: Row[];
  reviewed: boolean;
  confirmations: {
    a: string | null;
    b: string | null;
  };
  history: ReceiptChange[];
};

const roomIdRe = /^[A-Z0-9]{6,12}$/;

function roomKey(): Buffer {
  const base =
    process.env.PAKKA_ROOM_SECRET?.trim() || process.env.SARVAM_API_KEY?.trim();
  if (!base)
    throw new Problem("Room encryption is not configured on this server.", 503);
  return createHmac("sha256", base).update("pakka:room-enc:v1").digest();
}

function hashToken(token: string): string {
  return createHash("sha256")
    .update("pakka:tok:" + token)
    .digest("hex");
}

function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

export function generateRoomId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // unambiguous
  const bytes = randomBytes(8);
  let out = "";
  for (let i = 0; i < 8; i++) out += chars[bytes[i] % chars.length];
  return out;
}

export function generateToken(): string {
  return randomBytes(24).toString("base64url");
}

export function validateRoomId(id: string): string {
  const clean = id.trim().toUpperCase();
  if (!roomIdRe.test(clean)) throw new Problem("Invalid room code.", 400);
  return clean;
}

/* -------------------------------------------------------------------------- */
/* Stateless server-encrypted blind envelope (works on Vercel with zero DB!)  */
/* -------------------------------------------------------------------------- */

export const sealedSubmissionPayload = z.object({
  roomId: z.string().regex(roomIdRe),
  role: z.enum(["a", "b"]),
  label: z.string().max(120),
  text: z.string().trim().min(2).max(12000),
  language: z.enum(languageIds),
  evidenceNote: z.string().max(240).optional(),
  lockedAt: z.string(),
});
export type SealedSubmission = z.infer<typeof sealedSubmissionPayload>;

export function sealEnvelope(
  purpose: "blind-submit" | "shared-agreement",
  roomId: string,
  payload: unknown,
): string {
  const key = roomKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`pakka:${purpose}:${roomId}`));
  const compressed = deflateRawSync(
    Buffer.from(JSON.stringify(payload), "utf8"),
  );
  const encrypted = Buffer.concat([cipher.update(compressed), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "v1",
    purpose === "blind-submit" ? "s" : "r",
    roomId,
    iv.toString("base64url"),
    tag.toString("base64url"),
    encrypted.toString("base64url"),
  ].join(".");
}

export function openEnvelope<T>(
  purpose: "blind-submit" | "shared-agreement",
  token: string,
  schema: z.ZodType<T>,
): T {
  const invalid = new Problem(
    "This sealed room link is invalid, tampered with, or expired.",
    403,
  );
  if (typeof token !== "string" || token.length > 32000) throw invalid;
  const parts = token.split(".");
  if (parts.length !== 6) throw invalid;
  const [ver, tagKind, roomId, ivB64, tagB64, dataB64] = parts;
  const expectedKind = purpose === "blind-submit" ? "s" : "r";
  if (ver !== "v1" || tagKind !== expectedKind || !roomIdRe.test(roomId))
    throw invalid;
  try {
    const key = roomKey();
    const iv = Buffer.from(ivB64, "base64url");
    const tag = Buffer.from(tagB64, "base64url");
    const data = Buffer.from(dataB64, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAAD(Buffer.from(`pakka:${purpose}:${roomId}`));
    decipher.setAuthTag(tag);
    const compressed = Buffer.concat([decipher.update(data), decipher.final()]);
    const json = JSON.parse(inflateRawSync(compressed).toString("utf8"));
    return schema.parse(json);
  } catch {
    throw invalid;
  }
}

/* -------------------------------------------------------------------------- */
/* Persistent live rooms (Upstash Redis / Vercel KV or local JSON store)      */
/* -------------------------------------------------------------------------- */

export function roomModeInfo() {
  const storage = persistentRoomMode();
  return {
    storage,
    supportsLiveSync: storage !== "sealed-only",
  };
}

export function initialRowsFromComparison(comparison: Comparison): Row[] {
  return comparison.terms.map((t) => ({
    ...t,
    value: canAutoAccept(t) ? t.a : "",
  }));
}

export function requireAuthRole(
  room: RoomState,
  reqToken: string | null,
): Role {
  if (!reqToken || reqToken.length < 12)
    throw new Problem("Room access token required.", 401);
  const h = hashToken(reqToken);
  if (safeEqualHex(h, room.tokenHashA)) return "a";
  if (room.tokenHashB && safeEqualHex(h, room.tokenHashB)) return "b";
  throw new Problem("Unauthorized for this room.", 403);
}

/**
 * Strictly enforce server-side blind isolation.
 * Before BOTH participants lock, neither can see the other's text or evidence.
 */
export function serializeRoomForRole(room: RoomState, role: Role) {
  const bothLocked = !!room.submissionA && !!room.submissionB;
  const ownSub = role === "a" ? room.submissionA : room.submissionB;
  const otherSub = role === "a" ? room.submissionB : room.submissionA;

  return {
    id: room.id,
    label: room.label,
    role,
    revision: room.revision ?? 0,
    proposal: bothLocked
      ? normalizeProposal(room.proposal, room.version)
      : null,
    lastEvent: bothLocked ? (room.lastEvent ?? null) : null,
    recentConflict: bothLocked ? (room.recentConflict ?? null) : null,
    expiresAt: room.expiresAt ?? null,
    createdAt: room.createdAt,
    version: room.version,
    phase: room.phase,
    seatBJoined: !!room.tokenHashB,
    locked: {
      a: !!room.submissionA,
      b: !!room.submissionB,
      aAt: room.submissionA?.lockedAt ?? null,
      bAt: room.submissionB?.lockedAt ?? null,
    },
    ownSubmission: ownSub,
    // NEVER expose the other party's submission until both are locked server-side!
    submissions: bothLocked
      ? { a: room.submissionA, b: room.submissionB }
      : {
          a: role === "a" ? room.submissionA : null,
          b: role === "b" ? room.submissionB : null,
        },
    otherLocked: !!otherSub,
    comparison: bothLocked ? room.comparison : null,
    rows: bothLocked ? room.rows : [],
    reviewed: bothLocked ? room.reviewed : false,
    confirmations: room.confirmations,
    history: bothLocked ? room.history : [],
  };
}

export class RoomChanged extends Problem {
  constructor() {
    super("The room changed. Review the latest version and retry.", 409);
  }
}

export function computeRoomTtlSeconds(room: RoomState, now = Date.now()): number {
  const createdMs = Date.parse(room.createdAt);
  const maxRemainingSec = Number.isFinite(createdMs)
    ? Math.max(60, Math.floor((createdMs + ROOM_MAX_LIFETIME_MS - now) / 1000))
    : ROOM_TTL_SECONDS;
  const baseTtl =
    !room.tokenHashB && room.phase === "collecting"
      ? ROOM_TTL_UNJOINED_SECONDS
      : room.phase === "confirmed"
        ? ROOM_TTL_CONFIRMED_SECONDS
        : ROOM_TTL_SECONDS;
  return Math.min(baseTtl, maxRemainingSec);
}

export function isRoomExpired(room: RoomState, now = Date.now()): boolean {
  const createdMs = Date.parse(room.createdAt);
  const activeMs = room.lastActivityAt ? Date.parse(room.lastActivityAt) : createdMs;
  const expiresMs = room.expiresAt ? Date.parse(room.expiresAt) : NaN;

  if (Number.isFinite(expiresMs) && expiresMs <= now) return true;
  if (Number.isFinite(createdMs) && now - createdMs >= ROOM_MAX_LIFETIME_MS)
    return true;
  if (
    !room.tokenHashB &&
    room.phase === "collecting" &&
    Number.isFinite(activeMs) &&
    now - activeMs >= ROOM_TTL_UNJOINED_SECONDS * 1000
  ) {
    return true;
  }
  if (
    room.phase === "confirmed" &&
    Number.isFinite(activeMs) &&
    now - activeMs >= ROOM_TTL_CONFIRMED_SECONDS * 1000
  ) {
    return true;
  }
  return false;
}

const loaded = new WeakMap<RoomState, string>();

export async function loadRoom(id: string): Promise<RoomState> {
  const roomId = validateRoomId(id);
  const raw = await roomStoreGet(roomId);
  if (!raw) throw new Problem("Room not found or expired.", 404);
  let room: RoomState;
  try {
    room = JSON.parse(raw) as RoomState;
  } catch {
    await roomStoreDelete(roomId);
    throw new Problem("Room data was corrupted and has been cleared.", 404);
  }
  if (isRoomExpired(room)) {
    await roomStoreDelete(roomId);
    throw new Problem("This room has expired and been cleaned up.", 404);
  }
  // Defensively clear corrupt out-of-bounds proposals on legacy/migrated rooms.
  if (
    room.proposal &&
    (typeof room.proposal.index !== "number" ||
      !room.rows[room.proposal.index])
  ) {
    room.proposal = null;
  }
  loaded.set(room, raw);
  return room;
}

export async function saveRoom(room: RoomState): Promise<void> {
  const now = Date.now();
  const ttlSeconds = computeRoomTtlSeconds(room, now);
  room.lastActivityAt = new Date(now).toISOString();
  room.expiresAt = new Date(now + ttlSeconds * 1000).toISOString();
  room.revision = (room.revision ?? 0) + 1;
  const raw = JSON.stringify(room);
  if (
    !(await compareAndSetRoom(room.id, loaded.get(room) ?? null, raw, ttlSeconds))
  )
    throw new RoomChanged();
  loaded.set(room, raw);
}

export async function createLiveRoom(label: string) {
  if (persistentRoomMode() === "sealed-only") {
    throw new Problem(
      "Live synced rooms need Redis/KV storage on this deployment. Use Sealed Link mode instead.",
      503,
    );
  }
  // Best-effort rate-limited sweep of expired rooms without delaying creation.
  void cleanupStaleRooms();
  const id = generateRoomId();
  const token = generateToken();
  const nowIso = new Date().toISOString();
  const room: RoomState = {
    id,
    label: label.trim().slice(0, 120) || "Shared Agreement",
    createdAt: nowIso,
    lastActivityAt: nowIso,
    expiresAt: new Date(Date.now() + ROOM_TTL_UNJOINED_SECONDS * 1000).toISOString(),
    version: 1,
    phase: "collecting",
    tokenHashA: hashToken(token),
    tokenHashB: null,
    submissionA: null,
    submissionB: null,
    comparison: null,
    rows: [],
    reviewed: false,
    confirmations: { a: null, b: null },
    history: [],
  };
  await saveRoom(room);
  return { room: serializeRoomForRole(room, "a"), token };
}

export async function joinLiveRoom(id: string) {
  const roomId = validateRoomId(id);
  return withRoomLock(roomId, async () => {
    const room = await loadRoom(roomId);
    if (room.tokenHashB) {
      throw new Problem(
        "Participant B has already joined this room. Open it with Participant B's original link or start a new room.",
        409,
      );
    }
    const token = generateToken();
    room.tokenHashB = hashToken(token);
    await saveRoom(room);
    return { room: serializeRoomForRole(room, "b"), token };
  });
}

export async function submitToLiveRoom(
  id: string,
  reqToken: string | null,
  submission: { text: string; language: Language; evidenceNote?: string },
) {
  const roomId = validateRoomId(id);
  return withRoomLock(roomId, async () => {
    const room = await loadRoom(roomId);
    const role = requireAuthRole(room, reqToken);
    const existing = role === "a" ? room.submissionA : room.submissionB;
    if (existing) {
      throw new Problem(
        "Your side is already locked and cannot be rewritten before reveal.",
        409,
      );
    }
    const locked: LockedSubmission = {
      text: submission.text.trim(),
      language: submission.language,
      evidenceNote: submission.evidenceNote?.trim().slice(0, 240),
      lockedAt: new Date().toISOString(),
    };
    if (role === "a") room.submissionA = locked;
    else room.submissionB = locked;

    if (room.submissionA && room.submissionB) room.phase = "ready_to_compare";
    await saveRoom(room);
    return serializeRoomForRole(room, role);
  });
}

export async function removeLiveRoom(id: string, reqToken: string | null) {
  const room = await loadRoom(id);
  requireAuthRole(room, reqToken);
  await roomStoreDelete(room.id);
  return { deleted: true };
}

export function extractRoomToken(req: Request): string | null {
  const auth = req.headers.get("authorization");
  if (auth?.startsWith("Bearer ")) return auth.slice(7).trim();
  return req.headers.get("x-room-token")?.trim() || null;
}
