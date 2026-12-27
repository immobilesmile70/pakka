import { z } from "zod";
import { endpoint, input, Problem } from "../../../../lib/api";
import { structured } from "../../../../lib/compare";
import { languageIds, languages } from "../../../../lib/languages";
import {
  extractRoomToken,
  loadRoom,
  requireAuthRole,
  serializeRoomForRole,
  type Role,
} from "../../../../lib/rooms";
import { calculate, normalizeProposal } from "../../../../lib/resolution";

export const maxDuration = 120;

const focus = z.number().int().min(0).max(15);
const request = z.discriminatedUnion("stage", [
  z
    .object({
      stage: z.literal("account"),
      text: z.string().trim().min(2).max(12000),
      language: z.enum(languageIds),
    })
    .strict(),
  z
    .object({
      stage: z.literal("resolve"),
      text: z.string().trim().min(1).max(2000),
      language: z.enum(languageIds),
      index: focus,
      version: z.number().int().positive(),
      room: z.string().max(12).optional(),
      role: z.enum(["a", "b"]).optional(),
      mode: z.enum(["online_room", "in_person"]).optional(),
      mediationState: z.string().max(64).optional(),
      terms: z
        .array(
          z.object({
            topic: z.string().max(300),
            a: z.string().max(600),
            b: z.string().max(600),
            value: z.string().max(600),
          }),
        )
        .max(16)
        .optional(),
      draft: z.string().max(400).optional(),
      localDraft: z
        .object({
          index: focus,
          value: z.string().trim().min(1).max(400),
        })
        .optional(),
      proposalId: z.string().max(120).optional(),
    })
    .strict(),
]);

const interpretation = z.object({
  terms: z.array(z.object({ topic: z.string(), value: z.string() })),
});

const command = z.object({
  action: z.enum([
    "propose",
    "confirm_send",
    "cancel_draft",
    "accept_proposal",
    "counteroffer",
    "close",
    "repeat",
    "revisit",
    "next",
    "summary",
    "review",
    "clarify",
  ]),
  index: z.number().int(),
  value: z.string(),
  reply: z.string().optional(),
});

export const POST = endpoint(async (req) => {
  const data = await input(req, request);
  if (data.stage === "account") {
    // Deliberately has no access to rooms, previous turns or the other account.
    const prompt =
      "Break this single participant's deal description into one to six concise topic and value pairs. Even short fragments are meaningful. Separate goods or work, quantities, price including tax treatment, timing and conditions if present. Preserve numbers, negations, qualifiers, currency, units and dates. Never infer unstated commitments. For example, for '10 desks for INR 9000, Monday' extract Goods = 10 desks, Price = INR 9000 and Delivery = Monday. Do not answer as the other participant.";
    const wording = "Write in " + languages[data.language] + ".";
    const toPoints = (terms: { topic: string; value: string }[]) =>
      terms
        .map((t) => ({ topic: t.topic.trim(), value: t.value.trim() }))
        .filter((t) => t.topic && t.value)
        .map((t) => t.topic + " · " + t.value)
        .filter((p) => p.length <= 600)
        .slice(0, 6);
    const first = await structured(
      "sarvam-105b",
      interpretation,
      prompt,
      { description: data.text },
      wording,
    );
    let points = toPoints(first.terms);
    if (!points.length) {
      const retry = await structured(
        "sarvam-105b",
        interpretation,
        prompt +
          " IMPORTANT: Always return at least one non-empty topic/value pair summarizing the stated facts.",
        { description: data.text },
        wording,
      );
      points = toPoints(retry.terms);
    }
    if (!points.length)
      throw new Problem(
        "I couldn't isolate the terms. Add details or review your original words.",
        422,
      );
    return { ok: true, action: "preview", points };
  }

  let terms = data.terms;
  let draft = data.localDraft?.value ?? data.draft;
  let verifiedRole: Role = data.role ?? "a";
  let mode: "online_room" | "in_person" = data.mode ?? "in_person";
  let serverProposal: ReturnType<typeof normalizeProposal> = null;

  if (data.room) {
    const room = await loadRoom(data.room);
    verifiedRole = requireAuthRole(room, extractRoomToken(req));
    mode = "online_room";
    if (!room.submissionA || !room.submissionB || !room.comparison) {
      throw new Problem(
        "Wait for the latest comparison before discussing terms.",
        409,
      );
    }
    if (data.version !== room.version) {
      return Response.json(
        {
          error:
            "The agreement changed while you were writing. Review the latest state and try again.",
          code: "version_conflict",
          room: serializeRoomForRole(room, verifiedRole),
        },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
    terms = room.rows.map(({ topic, a, b, value }) => ({ topic, a, b, value }));
    serverProposal = normalizeProposal(room.proposal, room.version);
    draft = data.localDraft?.value ?? serverProposal?.value;
  }

  if (!terms?.[data.index]) throw new Problem("Choose a term to discuss.");

  const participant =
    verifiedRole === "a" ? "Participant A" : "Participant B";
  const other = verifiedRole === "a" ? "Participant B" : "Participant A";
  const hasLocalDraft = !!data.localDraft;
  const hasIncomingProposal =
    mode === "online_room" &&
    !!serverProposal &&
    serverProposal.by !== verifiedRole &&
    !serverProposal.approvals[verifiedRole];
  const hasAwaitingRemote =
    mode === "online_room" &&
    !!serverProposal &&
    serverProposal.by === verifiedRole &&
    serverProposal.approvals[verifiedRole];

  const authorizedActions = [
    ...(hasAwaitingRemote
      ? ["clarify"]
      : ["propose", "repeat", "summary", "clarify"]),
    ...(hasLocalDraft ? ["confirm_send", "cancel_draft"] : []),
    ...(hasIncomingProposal ? ["accept_proposal", "counteroffer"] : []),
    ...(!serverProposal && !hasLocalDraft ? ["revisit", "next", "review"] : []),
    ...(hasLocalDraft || hasIncomingProposal ? ["close"] : []),
  ];

  const plan = await structured(
    "sarvam-105b",
    command,
    `You are a calm, concise human facilitator routing one participant's message to a permitted action.
Context:
- Mode: ${mode} (${mode === "online_room" ? "asynchronous online room; you are ONLY speaking to " + participant + ", never to " + other + " in real time" : "shared device in person"}).
- Speaking to: ${participant}. Other participant: ${other}.
- Current term index: ${data.index} (${terms[data.index].topic}), agreement version: v${data.version}.
- State: ${data.mediationState ?? "ready"}.
- Local unconfirmed draft ready to send: ${hasLocalDraft ? `"${data.localDraft!.value}" (term ${data.localDraft!.index})` : "none"}.
- Server proposal awaiting ${participant}'s response: ${hasIncomingProposal ? `"${serverProposal!.value}" from ${other}` : "none"}.
- Authorized actions right now: ${authorizedActions.join(", ")}.

Rules:
- NEVER imply you spoke to, checked with, or got agreement from ${other} when you have not.
- If the participant states specific new wording, a correction, a compromise, or picks one side clearly, return action "propose" with a concise standalone replacement for just that term (normalize spoken numbers to digits; INR -> ₹; extra GST -> e.g. "₹50,000 + 18% GST"; never compute totals yourself; preserve units, dates, and qualifiers).
- If a local draft exists and the participant explicitly confirms sending it (e.g. "yes", "send it", "looks good, send to ${other}"), return action "confirm_send" with value "".
- If a local draft exists and the participant wants to drop it without new wording, return action "cancel_draft".
- If an incoming server proposal from ${other} exists and the participant explicitly accepts it verbatim, return action "accept_proposal".
- If an incoming server proposal exists and the participant wants to change it without giving exact wording yet, return action "counteroffer".
- Use "repeat" to read the question again, "revisit" for another term, "next" to skip, "summary" for shared terms, "review" to request final review.
- Otherwise return "clarify" with ONE short, natural question. Do not repeat the discrepancy unnecessarily.
- Populate "reply" with ONE brief, warm, human sentence (<= 22 words). For "propose" in online_room say something like "I'll send this wording to ${other} once you confirm." Never claim it is already sent unless action is "confirm_send".
- For any action other than "propose", set value to "".`,
    {
      terms: terms.map((term, index) => ({ index, ...term })),
      current: data.index,
      draft,
      localDraft: data.localDraft ?? null,
      reply: data.text,
    },
    "Write proposed terms in the participant's reply language (or " +
      languages[data.language] +
      " if ambiguous), preserving exact numeric digits, currency symbols (use ₹ for INR), %, dates, legal qualifiers, and GST notation. Write `reply` in " +
      languages[data.language] +
      ".",
  );

  // Enforce server-side authorization regardless of model output.
  let finalAction = plan.action;
  if (!authorizedActions.includes(finalAction)) {
    finalAction = "clarify";
  }

  if (finalAction === "propose") {
    if (
      !terms[plan.index] ||
      !plan.value.trim() ||
      plan.value.length > 400
    ) {
      throw new Problem(
        "I couldn't extract clear wording for that term. Try phrasing the exact amount or term.",
        422,
      );
    }
  }

  const safeIndex = terms[plan.index] ? plan.index : data.index;
  const safeValue = finalAction === "propose" ? plan.value.trim() : "";
  const safeReply =
    typeof plan.reply === "string" && plan.reply.trim().length <= 260
      ? plan.reply.trim()
      : undefined;

  // Re-verify room version after the LLM call so a concurrent proposal from the
  // other participant cannot be overridden by a stale routing decision.
  if (data.room) {
    const latestRoom = await loadRoom(data.room);
    const latestRole = requireAuthRole(latestRoom, extractRoomToken(req));
    if (latestRoom.version !== data.version) {
      const pending = normalizeProposal(latestRoom.proposal, latestRoom.version);
      const code =
        pending && pending.by !== latestRole
          ? "concurrent_proposal"
          : "version_conflict";
      return Response.json(
        {
          error:
            code === "concurrent_proposal"
              ? `The other participant sent a proposal while you were responding. Review their wording or suggest a change.`
              : "The agreement updated while processing your reply. Review the latest state.",
          code,
          room: serializeRoomForRole(latestRoom, latestRole),
        },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }
  }

  return {
    ok: true,
    version: data.version,
    action: finalAction,
    index: safeIndex,
    value: safeValue,
    reply: safeReply,
    calculation: finalAction === "propose" ? calculate(safeValue) : undefined,
  };
}, { tier: "ai" });
