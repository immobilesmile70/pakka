import { z } from "zod";
import { endpoint, input } from "../../../../lib/api";
import { languageIds } from "../../../../lib/languages";
import { generateRoomId, sealEnvelope } from "../../../../lib/rooms";

const sealSchema = z.object({
  label: z.string().trim().max(120).default("Shared Agreement"),
  text: z.string().trim().min(2).max(12000),
  language: z.enum(languageIds),
  evidenceNote: z.string().max(240).optional(),
});

export const POST = endpoint(async (req) => {
  const body = await input(req, sealSchema);
  const roomId = generateRoomId();
  const lockedAt = new Date().toISOString();
  const envelope = sealEnvelope("blind-submit", roomId, {
    roomId,
    role: "a",
    label: body.label || "Shared Agreement",
    text: body.text,
    language: body.language,
    ...(body.evidenceNote ? { evidenceNote: body.evidenceNote } : {}),
    lockedAt,
  });
  return {
    mode: "sealed",
    roomId,
    label: body.label || "Shared Agreement",
    lockedAt,
    envelope,
  };
}, 12);
