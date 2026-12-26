import { z } from "zod";
import { endpoint, input, Problem } from "../../../../../lib/api";
import {
  decide,
  normalizeProposal,
  type Decision,
} from "../../../../../lib/resolution";
import { compare } from "../../../../../lib/compare";
import { languageIds } from "../../../../../lib/languages";
import {
  extractRoomToken,
  initialRowsFromComparison,
  joinLiveRoom,
  loadRoom,
  requireAuthRole,
  RoomChanged,
  saveRoom,
  serializeRoomForRole,
  submitToLiveRoom,
  type Role,
  type RoomState,
} from "../../../../../lib/rooms";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

const idempotencyKeySchema = z
  .string()
  .trim()
  .min(6)
  .max(120)
  .regex(/^[a-zA-Z0-9_-]+$/)
  .optional();

const submitSchema = z.object({
  text: z.string().trim().min(2).max(12000),
  language: z.enum(languageIds),
  evidenceNote: z.string().max(240).optional(),
});

const updateSchema = z
  .object({
    index: z.number().int().min(0).max(15),
    value: z.string().trim().min(1).max(400),
    expectedVersion: z.number().int().min(1),
    confirmSend: z.boolean().optional(),
    expectedProposalId: z.string().max(120).nullable().optional(),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

const proposalDecisionSchema = z
  .object({
    expectedVersion: z.number().int().min(1),
    proposalId: z.string().max(120).optional(),
    idempotencyKey: idempotencyKeySchema,
  })
  .strict();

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

function conflictResponse(
  error: string,
  code: string,
  room: RoomState,
  role: Role,
) {
  return Response.json(
    {
      error,
      code,
      room: serializeRoomForRole(room, role),
    },
    { status: 409, headers: { "Cache-Control": "no-store" } },
  );
}

function recordMutation(
  room: RoomState,
  key: string | undefined,
  action: string,
  outcome: string,
) {
  if (!key) return;
  const list = room.processedMutations ?? [];
  room.processedMutations = [
    ...list.filter((m) => m.key !== key).slice(-29),
    { key, action, version: room.version, outcome },
  ];
}

type Ctx = { params: Promise<{ id: string; action: string }> };

export async function POST(req: Request, ctx: Ctx) {
  return endpoint(async () => {
    const { id, action } = await ctx.params;

    async function perform(req: Request) {
      if (action === "join") {
        return joinLiveRoom(id);
      }

      if (action === "submit") {
        const body = await input(req, submitSchema);
        return submitToLiveRoom(id, extractRoomToken(req), body);
      }

      const room = await loadRoom(id);
      const role = requireAuthRole(room, extractRoomToken(req));
      const otherLabel = role === "a" ? "Participant B" : "Participant A";
      const normalizedProposal = normalizeProposal(room.proposal, room.version);
      room.proposal = normalizedProposal;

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
          a: {
            text: room.submissionA.text,
            language: room.submissionA.language,
          },
          b: {
            text: room.submissionB.text,
            language: room.submissionB.language,
          },
        });
        room.comparison = comparison;
        room.rows = initialRowsFromComparison(comparison);
        room.reviewed = !comparison.flags.length;
        room.phase = "reviewing";
        room.confirmations = { a: null, b: null };
        try {
          await saveRoom(room);
        } catch (err) {
          if (err instanceof RoomChanged) {
            const latest = await loadRoom(id);
            if (latest.comparison && latest.rows.length > 0) {
              return serializeRoomForRole(latest, role);
            }
          }
          throw err;
        }
        return serializeRoomForRole(room, role);
      }

      if (
        !room.comparison ||
        !room.submissionA ||
        !room.submissionB ||
        (room.phase !== "reviewing" && room.phase !== "confirmed")
      ) {
        throw new Problem("Wait for comparison before reviewing terms.", 409);
      }

      const proposalActions = [
        "update",
        "send_proposal",
        "approve",
        "dismiss",
        "withdraw",
        "decline",
      ] as const;

      if ((proposalActions as readonly string[]).includes(action)) {
        const isWriteProposal =
          action === "update" || action === "send_proposal";
        const body = isWriteProposal
          ? await input(req, updateSchema)
          : await input(req, proposalDecisionSchema);

        // Idempotent replay: safely return the authoritative room without re-applying.
        if (body.idempotencyKey) {
          const prior = room.processedMutations?.find(
            (m) => m.key === body.idempotencyKey,
          );
          if (prior) {
            return {
              ...serializeRoomForRole(room, role),
              outcome: prior.outcome,
              deduplicated: true,
            };
          }
        }

        // Check stale version or competing simultaneous proposals deterministically.
        if (body.expectedVersion !== room.version) {
          const pending = normalizedProposal;
          const code =
            pending && pending.by !== role
              ? "concurrent_proposal"
              : pending && pending.by === role
                ? "already_pending"
                : !pending &&
                    (action === "approve" ||
                      action === "withdraw" ||
                      action === "decline")
                  ? "proposal_withdrawn"
                  : "version_conflict";
          const msg =
            code === "concurrent_proposal"
              ? `${otherLabel} sent a proposal just before yours. Review their wording or suggest a change.`
              : code === "already_pending"
                ? "You already have a proposal waiting for confirmation."
                : code === "proposal_withdrawn"
                  ? "That proposal is no longer pending. The room has been refreshed."
                  : "This agreement changed. Review the latest version and try again.";
          return conflictResponse(msg, code, room, role);
        }

        // Prevent accidental overwrite when another proposal arrived on the same version.
        if (
          isWriteProposal &&
          normalizedProposal &&
          (body as z.infer<typeof updateSchema>).expectedProposalId ===
            undefined &&
          normalizedProposal.by !== role
        ) {
          return conflictResponse(
            `${otherLabel} sent a proposal on this term. Review their wording or suggest a change.`,
            "concurrent_proposal",
            room,
            role,
          );
        }

        const nextVersion = room.version + 1;
        const request: Decision = isWriteProposal
          ? {
              action:
                action === "send_proposal" ? "send_proposal" : "update",
              index: (body as z.infer<typeof updateSchema>).index,
              value: (body as z.infer<typeof updateSchema>).value,
              confirmSend:
                action === "send_proposal" ||
                (body as z.infer<typeof updateSchema>).confirmSend,
              expectedProposalId: (body as z.infer<typeof updateSchema>)
                .expectedProposalId,
              idempotencyKey: body.idempotencyKey,
              version: nextVersion,
            }
          : {
              action: action as "approve" | "dismiss" | "withdraw" | "decline",
              proposalId: (body as z.infer<typeof proposalDecisionSchema>)
                .proposalId,
              idempotencyKey: body.idempotencyKey,
            };

        const result = decide(room.rows, normalizedProposal, role, request);
        if (!result.ok) {
          return conflictResponse(result.error, result.code, room, role);
        }

        const now = new Date().toISOString();
        room.phase = "reviewing";
        room.proposal = result.proposal;
        room.confirmations = { a: null, b: null };

        if (result.action !== "await_other") {
          room.version = nextVersion;
        }

        if (
          result.action === "proposal_sent" ||
          result.action === "counteroffer_sent"
        ) {
          const prop = result.proposal;
          room.lastEvent = {
            type:
              result.action === "counteroffer_sent"
                ? "counteroffer_sent"
                : "proposal_sent",
            by: role,
            proposalId: prop.id,
            index: prop.index,
            topic: room.rows[prop.index].topic,
            value: prop.value,
            version: room.version,
            at: now,
            idempotencyKey: body.idempotencyKey,
          };
        } else if (result.action === "apply") {
          room.rows = result.rows;
          const { id: proposalId, by, index, value } = result.applied;
          room.history = [
            ...room.history.slice(-49),
            {
              version: room.version,
              by,
              topic: room.rows[index].topic,
              value,
              at: now,
            },
          ];
          room.lastEvent = {
            type: "proposal_accepted",
            by: role,
            proposalId,
            index,
            topic: room.rows[index].topic,
            value,
            version: room.version,
            at: now,
            idempotencyKey: body.idempotencyKey,
          };
        } else if (result.action === "withdrawn") {
          const w = result.withdrawn;
          room.lastEvent = {
            type: "proposal_withdrawn",
            by: role,
            proposalId: w.id,
            index: w.index,
            topic: room.rows[w.index].topic,
            value: w.value,
            version: room.version,
            at: now,
            idempotencyKey: body.idempotencyKey,
          };
        } else if (result.action === "declined") {
          const dec = result.declined;
          room.lastEvent = {
            type: "proposal_declined",
            by: role,
            proposalId: dec.id,
            index: dec.index,
            topic: room.rows[dec.index].topic,
            value: dec.value,
            version: room.version,
            at: now,
            idempotencyKey: body.idempotencyKey,
          };
        }

        recordMutation(room, body.idempotencyKey, action, result.action);

        try {
          await saveRoom(room);
        } catch (err) {
          if (err instanceof RoomChanged && isWriteProposal) {
            const latest = await loadRoom(id);
            const pending = normalizeProposal(latest.proposal, latest.version);
            const code =
              pending && pending.by !== role
                ? "concurrent_proposal"
                : "room_changed";
            const msg =
              code === "concurrent_proposal"
                ? `${otherLabel} sent a proposal at the same moment. Review their wording or suggest a change.`
                : "The room updated while sending. Please review the latest state.";
            return conflictResponse(msg, code, latest, role);
          }
          throw err;
        }
        return { ...serializeRoomForRole(room, role), outcome: result.action };
      }

      if (room.proposal) {
        return conflictResponse(
          "Review the pending proposal first.",
          "pending_proposal",
          room,
          role,
        );
      }

      if (action === "add-term") {
        const body = await input(req, addTermSchema);
        if (body.expectedVersion !== room.version) {
          return conflictResponse(
            "The agreement changed. Review the latest version.",
            "version_conflict",
            room,
            role,
          );
        }
        if (room.rows.length >= 16) {
          throw new Problem("Maximum 16 terms per agreement.", 400);
        }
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
        room.lastEvent = {
          type: "term_added",
          by: role,
          index: room.rows.length - 1,
          topic: body.topic,
          version: room.version,
          at: new Date().toISOString(),
        };
        await saveRoom(room);
        return serializeRoomForRole(room, role);
      }

      if (action === "review-notes") {
        const body = await input(req, reviewSchema);
        if (body.expectedVersion !== room.version) {
          return conflictResponse(
            "The agreement changed. Refresh and check again.",
            "version_conflict",
            room,
            role,
          );
        }
        room.reviewed = body.reviewed;
        if (!body.reviewed) {
          room.confirmations = { a: null, b: null };
          room.phase = "reviewing";
        }
        room.lastEvent = {
          type: "notes_reviewed",
          by: role,
          version: room.version,
          at: new Date().toISOString(),
        };
        await saveRoom(room);
        return serializeRoomForRole(room, role);
      }

      if (action === "confirm") {
        const body = await input(req, confirmSchema);
        if (body.version !== room.version) {
          return conflictResponse(
            "Terms changed since you opened this view (now v" +
              room.version +
              "). Review the latest wording before confirming.",
            "version_conflict",
            room,
            role,
          );
        }
        if (body.agreed && room.rows.some((r) => !r.value.trim())) {
          throw new Problem("Resolve all open terms before confirming.", 409);
        }
        if (
          body.agreed &&
          (room.comparison?.flags.length ?? 0) > 0 &&
          !room.reviewed
        ) {
          throw new Problem(
            "Review the independent audit notes before confirming.",
            409,
          );
        }
        if (body.agreed === !!room.confirmations[role]) {
          return serializeRoomForRole(room, role);
        }
        room.confirmations[role] = body.agreed
          ? new Date().toISOString()
          : null;
        room.phase =
          room.confirmations.a && room.confirmations.b
            ? "confirmed"
            : "reviewing";
        await saveRoom(room);
        return serializeRoomForRole(room, role);
      }

      throw new Problem("Unknown room action.", 404);
    }

    // Two seats may lock, accept, or confirm simultaneously. Retry only
    // independent idempotent decisions against the latest room state.
    const retry = ["approve", "submit", "confirm", "withdraw", "decline"].includes(
      action,
    )
      ? req.clone()
      : null;
    try {
      return await perform(req);
    } catch (error) {
      if (retry && error instanceof RoomChanged) return perform(retry);
      throw error;
    }
  }, 40)(req);
}
