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
  acquireCompareLock,
  releaseCompareLock,
  withRoomLock,
} from "../../../../../lib/room-store";
import {
  extractRoomToken,
  initialRowsFromComparison,
  joinLiveRoom,
  loadRoom,
  requireAuthRole,
  saveRoom,
  serializeRoomForRole,
  submitToLiveRoom,
  validateRoomId,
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

function normWording(s: string): string {
  return s.trim().replace(/\s+/g, " ").toLowerCase();
}

function conflictResponse(
  error: string,
  code: string,
  room: RoomState,
  role: Role,
  conflict?: {
    competingBy: Role;
    competingValue: string;
    winnerBy: Role;
    winnerValue: string;
    index: number;
    topic?: string;
  },
) {
  return Response.json(
    {
      error,
      code,
      room: serializeRoomForRole(room, role),
      ...(conflict ? { conflict } : {}),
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
  return endpoint(
    async () => {
      const { id, action } = await ctx.params;
      const roomId = validateRoomId(id);

      if (action === "join") {
        return joinLiveRoom(roomId);
      }

      if (action === "submit") {
        const body = await input(req, submitSchema);
        return submitToLiveRoom(roomId, extractRoomToken(req), body);
      }

      const token = extractRoomToken(req);

      // Compare runs an expensive LLM pipeline outside the short mutation lock,
      // guarded by a dedicated compare-inflight lock so both seats don't pay twice.
      if (action === "compare") {
        const pre = await loadRoom(roomId);
        const role = requireAuthRole(pre, token);
        if (!pre.submissionA || !pre.submissionB) {
          throw new Problem(
            "Both participants must lock their submissions before comparing.",
            409,
          );
        }
        if (pre.comparison && pre.rows.length > 0) {
          return serializeRoomForRole(pre, role);
        }

        const cmpLock = await acquireCompareLock(roomId);
        if (!cmpLock) {
          const latest = await loadRoom(roomId);
          if (latest.comparison && latest.rows.length > 0) {
            return serializeRoomForRole(latest, role);
          }
          return conflictResponse(
            "Comparison is already running. Please wait a moment.",
            "compare_in_progress",
            latest,
            role,
          );
        }

        try {
          const comparison = await compare({
            a: {
              text: pre.submissionA.text,
              language: pre.submissionA.language,
            },
            b: {
              text: pre.submissionB.text,
              language: pre.submissionB.language,
            },
          });
          return await withRoomLock(roomId, async () => {
            const room = await loadRoom(roomId);
            const authedRole = requireAuthRole(room, token);
            if (room.comparison && room.rows.length > 0) {
              return serializeRoomForRole(room, authedRole);
            }
            room.comparison = comparison;
            room.rows = initialRowsFromComparison(comparison);
            room.reviewed = !comparison.flags.length;
            room.phase = "reviewing";
            room.confirmations = { a: null, b: null };
            await saveRoom(room);
            return serializeRoomForRole(room, authedRole);
          });
        } finally {
          await releaseCompareLock(roomId, cmpLock);
        }
      }

      // Pre-parse request body before acquiring the distributed room lock.
      const proposalActions = [
        "update",
        "send_proposal",
        "approve",
        "dismiss",
        "withdraw",
        "decline",
      ] as const;
      const isProposalAction = (proposalActions as readonly string[]).includes(
        action,
      );
      const isWriteProposal =
        action === "update" || action === "send_proposal";

      const parsedWriteBody = isWriteProposal
        ? await input(req, updateSchema)
        : null;
      const parsedDecisionBody =
        isProposalAction && !isWriteProposal
          ? await input(req, proposalDecisionSchema)
          : null;
      const parsedAddTerm =
        action === "add-term" ? await input(req, addTermSchema) : null;
      const parsedReview =
        action === "review-notes" ? await input(req, reviewSchema) : null;
      const parsedConfirm =
        action === "confirm" ? await input(req, confirmSchema) : null;

      // Serialize all state transitions for this room via Redis lock (or local file lock).
      return withRoomLock(roomId, async () => {
        const room = await loadRoom(roomId);
        const role = requireAuthRole(room, token);
        const otherLabel = role === "a" ? "Participant B" : "Participant A";
        const normalizedProposal = normalizeProposal(
          room.proposal,
          room.version,
        );
        room.proposal = normalizedProposal;

        if (
          !room.comparison ||
          !room.submissionA ||
          !room.submissionB ||
          (room.phase !== "reviewing" && room.phase !== "confirmed")
        ) {
          throw new Problem("Wait for comparison before reviewing terms.", 409);
        }

        if (isProposalAction) {
          const body = parsedWriteBody ?? parsedDecisionBody!;

          // Idempotent replay: return the authoritative room without re-applying.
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

          // Deterministic server-side conflict resolver when a competing proposal
          // arrived from the other participant before this request acquired the lock.
          if (
            isWriteProposal &&
            parsedWriteBody &&
            normalizedProposal &&
            normalizedProposal.by !== role &&
            (parsedWriteBody.expectedProposalId === null ||
              parsedWriteBody.expectedProposalId === undefined ||
              parsedWriteBody.expectedVersion !== room.version)
          ) {
            const sameIssue = parsedWriteBody.index === normalizedProposal.index;
            const exactConverge =
              sameIssue &&
              normWording(parsedWriteBody.value) ===
                normWording(normalizedProposal.value);

            if (exactConverge) {
              // Both participants independently sent the exact same wording —
              // safely resolve into mutual agreement!
              const merged = decide(room.rows, normalizedProposal, role, {
                action: "approve",
                proposalId: normalizedProposal.id,
                idempotencyKey: parsedWriteBody.idempotencyKey,
              });
              if (merged.ok && merged.action === "apply") {
                const now = new Date().toISOString();
                room.version += 1;
                room.phase = "reviewing";
                room.proposal = null;
                room.confirmations = { a: null, b: null };
                room.rows = merged.rows;
                const { id: proposalId, by, index, value } = merged.applied;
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
                  idempotencyKey: parsedWriteBody.idempotencyKey,
                };
                room.recentConflict = {
                  at: now,
                  competingBy: role,
                  competingValue: parsedWriteBody.value,
                  winnerBy: normalizedProposal.by,
                  winnerValue: normalizedProposal.value,
                  index,
                  topic: room.rows[index].topic,
                  resolved: "converged",
                };
                recordMutation(
                  room,
                  parsedWriteBody.idempotencyKey,
                  action,
                  "apply",
                );
                await saveRoom(room);
                return {
                  ...serializeRoomForRole(room, role),
                  outcome: "apply",
                  converged: true,
                };
              }
            }

            // Conflicting simultaneous proposals: first-locked wins deterministically.
            return conflictResponse(
              `${otherLabel} proposed "${normalizedProposal.value}" just before your "${parsedWriteBody.value}". Review their wording or suggest a change.`,
              "concurrent_proposal",
              room,
              role,
              {
                competingBy: role,
                competingValue: parsedWriteBody.value,
                winnerBy: normalizedProposal.by,
                winnerValue: normalizedProposal.value,
                index: normalizedProposal.index,
                topic: room.rows[normalizedProposal.index]?.topic,
              },
            );
          }

          // Prevent sender accidental overwrite on double-tap without matching proposalId.
          if (
            isWriteProposal &&
            parsedWriteBody &&
            normalizedProposal &&
            normalizedProposal.by === role &&
            parsedWriteBody.expectedProposalId === undefined
          ) {
            return conflictResponse(
              "You already have a proposal waiting for confirmation.",
              "already_pending",
              room,
              role,
            );
          }

          // Check stale version deterministically.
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

          const nextVersion = room.version + 1;
          const request: Decision =
            isWriteProposal && parsedWriteBody
              ? {
                  action:
                    action === "send_proposal" ? "send_proposal" : "update",
                  index: parsedWriteBody.index,
                  value: parsedWriteBody.value,
                  confirmSend:
                    action === "send_proposal" || parsedWriteBody.confirmSend,
                  expectedProposalId: parsedWriteBody.expectedProposalId,
                  idempotencyKey: parsedWriteBody.idempotencyKey,
                  version: nextVersion,
                }
              : {
                  action: action as
                    | "approve"
                    | "dismiss"
                    | "withdraw"
                    | "decline",
                  proposalId: parsedDecisionBody?.proposalId,
                  idempotencyKey: parsedDecisionBody?.idempotencyKey,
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
          await saveRoom(room);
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

        if (action === "add-term" && parsedAddTerm) {
          if (parsedAddTerm.expectedVersion !== room.version) {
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
            topic: parsedAddTerm.topic,
            category: "other",
            a: "",
            b: "",
            sourceExcerptA: "",
            sourceExcerptB: "",
            status: "missing",
            confidence: 1,
            explanation: "Added manually by a participant during review.",
            question: `What should both parties agree on for ${parsedAddTerm.topic}?`,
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
              topic: parsedAddTerm.topic,
              value: "(added term)",
              at: new Date().toISOString(),
            },
          ];
          room.lastEvent = {
            type: "term_added",
            by: role,
            index: room.rows.length - 1,
            topic: parsedAddTerm.topic,
            version: room.version,
            at: new Date().toISOString(),
          };
          await saveRoom(room);
          return serializeRoomForRole(room, role);
        }

        if (action === "review-notes" && parsedReview) {
          if (parsedReview.expectedVersion !== room.version) {
            return conflictResponse(
              "The agreement changed. Refresh and check again.",
              "version_conflict",
              room,
              role,
            );
          }
          room.reviewed = parsedReview.reviewed;
          if (!parsedReview.reviewed) {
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

        if (action === "confirm" && parsedConfirm) {
          if (parsedConfirm.version !== room.version) {
            return conflictResponse(
              "Terms changed since you opened this view (now v" +
                room.version +
                "). Review the latest wording before confirming.",
              "version_conflict",
              room,
              role,
            );
          }
          if (parsedConfirm.agreed && room.rows.some((r) => !r.value.trim())) {
            throw new Problem("Resolve all open terms before confirming.", 409);
          }
          if (
            parsedConfirm.agreed &&
            (room.comparison?.flags.length ?? 0) > 0 &&
            !room.reviewed
          ) {
            throw new Problem(
              "Review the independent audit notes before confirming.",
              409,
            );
          }
          if (parsedConfirm.agreed === !!room.confirmations[role]) {
            return serializeRoomForRole(room, role);
          }
          room.confirmations[role] = parsedConfirm.agreed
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
      });
    },
    { tier: "room" },
  )(req);
}
