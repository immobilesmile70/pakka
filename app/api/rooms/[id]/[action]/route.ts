import { z } from "zod";
import { endpoint, input, Problem } from "../../../../../lib/api";
import { compare } from "../../../../../lib/compare";
import { languageIds } from "../../../../../lib/languages";
import {
  extractRoomToken,
  initialRowsFromComparison,
  joinLiveRoom,
  loadRoom,
  requireAuthRole,
  saveRoom,
  serializeRoomForRole,
  submitToLiveRoom,
} from "../../../../../lib/rooms";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const submitSchema = z.object({
  text: z.string().trim().min(2).max(12000),
  language: z.enum(languageIds),
  evidenceNote: z.string().max(240).optional(),
});

const updateSchema = z.object({
  index: z.number().int().min(0).max(15),
  value: z.string().max(400),
  expectedVersion: z.number().int().min(1),
});

const reviewSchema = z.object({
  reviewed: z.boolean(),
  expectedVersion: z.number().int().min(1),
});

const confirmSchema = z.object({
  agreed: z.boolean(),
  version: z.number().int().min(1),
});

const addTermSchema = z.object({
  topic: z.string().trim().min(1).max(120).default("Additional term"),
  expectedVersion: z.number().int().min(1),
});

type Ctx = { params: Promise<{ id: string; action: string }> };

export async function POST(req: Request, ctx: Ctx) {
  return endpoint(async () => {
    const { id, action } = await ctx.params;

    if (action === "join") {
      return joinLiveRoom(id);
    }

    if (action === "submit") {
      const body = await input(req, submitSchema);
      return submitToLiveRoom(id, extractRoomToken(req), body);
    }

    const room = await loadRoom(id);
    const role = requireAuthRole(room, extractRoomToken(req));

    if (action === "compare") {
      if (!room.submissionA || !room.submissionB) {
        throw new Problem(
          "Both participants must lock their submissions before comparing.",
          409,
        );
      }
      if (room.comparison && room.rows.length > 0) {
        return serializeRoomForRole(room, role);
      }
      const comparison = await compare({
        a: { text: room.submissionA.text, language: room.submissionA.language },
        b: { text: room.submissionB.text, language: room.submissionB.language },
      });
      room.comparison = comparison;
      room.rows = initialRowsFromComparison(comparison);
      room.reviewed = !comparison.flags.length;
      room.phase = "reviewing";
      room.confirmations = { a: null, b: null };
      await saveRoom(room);
      return serializeRoomForRole(room, role);
    }

    if (action === "update") {
      const body = await input(req, updateSchema);
      if (room.phase !== "reviewing" && room.phase !== "confirmed") {
        throw new Problem("Wait until both sides are revealed before editing.", 409);
      }
      if (body.expectedVersion !== room.version) {
        throw new Problem(
          "The agreement was updated by the other participant. Refresh and review the latest version.",
          409,
        );
      }
      const target = room.rows[body.index];
      if (!target) throw new Problem("Term not found.", 404);
      const nextVal = body.value.trim();
      if (target.value.trim() !== nextVal) {
        room.rows[body.index] = { ...target, value: body.value };
        room.version += 1;
        // Editing any term invalidates BOTH confirmations immediately.
        room.confirmations = { a: null, b: null };
        room.phase = "reviewing";
        room.history = [
          ...room.history.slice(-49),
          {
            version: room.version,
            by: role,
            topic: target.topic,
            value: nextVal,
            at: new Date().toISOString(),
          },
        ];
        await saveRoom(room);
      }
      return serializeRoomForRole(room, role);
    }

    if (action === "add-term") {
      const body = await input(req, addTermSchema);
      if (room.phase !== "reviewing" && room.phase !== "confirmed") {
        throw new Problem("Wait until comparison finishes before adding terms.", 409);
      }
      if (body.expectedVersion !== room.version) {
        throw new Problem("The agreement changed. Review the latest version.", 409);
      }
      if (room.rows.length >= 16)
        throw new Problem("Maximum 16 terms per agreement.", 400);
      room.rows.push({
        topic: body.topic,
        category: "other",
        a: "",
        b: "",
        sourceExcerptA: "",
        sourceExcerptB: "",
        status: "missing",
        confidence: 1,
        explanation: "Added manually by a participant during review.",
        question: `What should both parties agree on for ${body.topic}?`,
        decisionSource: "deterministic",
        matchedBy: ["manual:added"],
        value: "",
      });
      room.version += 1;
      room.confirmations = { a: null, b: null };
      room.phase = "reviewing";
      room.history = [
        ...room.history.slice(-49),
        {
          version: room.version,
          by: role,
          topic: body.topic,
          value: "(added term)",
          at: new Date().toISOString(),
        },
      ];
      await saveRoom(room);
      return serializeRoomForRole(room, role);
    }

    if (action === "review-notes") {
      const body = await input(req, reviewSchema);
      if (body.expectedVersion !== room.version) {
        throw new Problem("The agreement changed. Refresh and check again.", 409);
      }
      room.reviewed = body.reviewed;
      if (!body.reviewed) {
        room.confirmations = { a: null, b: null };
        room.phase = "reviewing";
      }
      await saveRoom(room);
      return serializeRoomForRole(room, role);
    }

    if (action === "confirm") {
      const body = await input(req, confirmSchema);
      if (room.phase !== "reviewing" && room.phase !== "confirmed") {
        throw new Problem("Nothing ready to confirm yet.", 409);
      }
      if (body.version !== room.version) {
        throw new Problem(
          "Terms changed since you opened this view (now v" +
            room.version +
            "). Review the latest wording before confirming.",
          409,
        );
      }
      if (body.agreed && room.rows.some((r) => !r.value.trim())) {
        throw new Problem("Resolve all open terms before confirming.", 409);
      }
      if (body.agreed && (room.comparison?.flags.length ?? 0) > 0 && !room.reviewed) {
        throw new Problem("Review the independent audit notes before confirming.", 409);
      }
      room.confirmations[role] = body.agreed ? new Date().toISOString() : null;
      room.phase =
        room.confirmations.a && room.confirmations.b ? "confirmed" : "reviewing";
      await saveRoom(room);
      return serializeRoomForRole(room, role);
    }

    throw new Problem("Unknown room action.", 404);
  }, 40)(req);
}
