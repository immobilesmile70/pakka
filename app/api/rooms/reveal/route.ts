import { z } from "zod";
import { endpoint, input } from "../../../../lib/api";
import { languageIds } from "../../../../lib/languages";
import { compare } from "../../../../lib/compare";
import {
  initialRowsFromComparison,
  openEnvelope,
  sealedSubmissionPayload,
} from "../../../../lib/rooms";

const revealSchema = z.object({
  envelope: z.string().min(20).max(32000),
  text: z.string().trim().min(2).max(12000),
  language: z.enum(languageIds),
  evidenceNote: z.string().max(240).optional(),
});

export const maxDuration = 120;
export const POST = endpoint(async (req) => {
  const body = await input(req, revealSchema);
  const subA = openEnvelope("blind-submit", body.envelope, sealedSubmissionPayload);
  const subB = {
    text: body.text,
    language: body.language,
    ...(body.evidenceNote ? { evidenceNote: body.evidenceNote } : {}),
    lockedAt: new Date().toISOString(),
  };
  const comparison = await compare({
    a: { text: subA.text, language: subA.language },
    b: { text: subB.text, language: subB.language },
  });
  const rows = initialRowsFromComparison(comparison);
  return {
    mode: "sealed",
    roomId: subA.roomId,
    label: subA.label,
    version: 1,
    submissions: {
      a: {
        text: subA.text,
        language: subA.language,
        evidenceNote: subA.evidenceNote,
        lockedAt: subA.lockedAt,
      },
      b: subB,
    },
    comparison,
    rows,
  };
}, 6);
