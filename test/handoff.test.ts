import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildMediatorContext,
  buildVoiceAgentVariables,
  deriveMediationState,
  describeMediationState,
  type DeriveInput,
  type MediationState,
} from "../lib/mediation-state";
import { decide, nextIssue, normalizeProposal } from "../lib/resolution";
import { DEMO_SCENARIOS } from "../lib/demo-scenarios";
import { handoffUI } from "../lib/handoff-ui";
import { languageIds } from "../lib/languages";
import {
  createLiveRoom,
  initialRowsFromComparison,
  joinLiveRoom,
  loadRoom,
  saveRoom,
  submitToLiveRoom,
} from "../lib/rooms";
import { POST as route } from "../app/api/rooms/[id]/[action]/route";

const comparison = DEMO_SCENARIOS[0].snapshot!;
const rows = initialRowsFromComparison(comparison);
const openIdx = nextIssue(rows)!;

const baseInput: DeriveInput = {
  mode: "online_room",
  role: "a",
  serverProposal: null,
  localDraft: null,
  counteringProposalId: null,
  justResolved: false,
  reconnecting: false,
  hasError: false,
  sendingProposal: false,
  acceptingProposal: false,
  recording: false,
  processing: false,
  drafting: false,
};

test("explicit mediation state machine distinguishes all 13 states deterministically", () => {
  const propA = {
    id: "prop_a1",
    index: openIdx,
    value: "₹50,000 + 18% GST",
    by: "a" as const,
    version: 2,
    approvals: { a: true, b: false },
    createdAt: new Date().toISOString(),
  };

  const cases: [MediationState, Partial<typeof baseInput>][] = [
    ["ready", {}],
    ["listening", { recording: true }],
    ["processing", { processing: true }],
    ["drafting", { drafting: true }],
    [
      "awaiting_local_confirmation",
      { localDraft: { index: openIdx, value: "₹50,000 + 18% GST" } },
    ],
    ["sending_proposal", { sendingProposal: true }],
    ["awaiting_remote_confirmation", { serverProposal: propA }],
    ["incoming_proposal", { role: "b", serverProposal: propA }],
    ["accepting_proposal", { role: "b", serverProposal: propA, acceptingProposal: true }],
    [
      "counteroffer",
      {
        role: "b",
        serverProposal: propA,
        counteringProposalId: propA.id,
      },
    ],
    ["resolved", { justResolved: true }],
    ["reconnecting", { reconnecting: true }],
    ["error", { hasError: true }],
  ];

  for (const [expected, overrides] of cases) {
    assert.equal(deriveMediationState({ ...baseInput, ...overrides }), expected);
    const desc = describeMediationState(expected, "Participant A", "Participant B");
    assert.ok(desc.what.length > 0 && desc.who.length > 0 && desc.next.length > 0 && desc.recovery.length > 0);
  }
});

test("mediator context and Voice Agents variables accurately identify participant, mode, proposal and authorized actions", () => {
  const propA = {
    id: "prop_ctx",
    index: openIdx,
    value: "₹50,000 + 18% GST",
    by: "a" as const,
    version: 3,
    approvals: { a: true, b: false },
    createdAt: new Date().toISOString(),
  };
  const ctxA = buildMediatorContext({
    mode: "online_room",
    role: "a",
    rows,
    issueIndex: openIdx,
    version: 3,
    serverProposal: propA,
    localDraft: null,
    state: "awaiting_remote_confirmation",
  });
  assert.equal(ctxA.participant, "Participant A");
  assert.equal(ctxA.otherParticipant, "Participant B");
  assert.equal(ctxA.nextActor, "Participant B");
  assert.equal(ctxA.awaitingConfirmation, true);
  assert.deepEqual(ctxA.authorizedActions, ["withdraw_proposal", "retry"]);

  const varsA = buildVoiceAgentVariables(rows, ctxA);
  assert.equal(varsA.participant_role, "Participant A");
  assert.equal(varsA.other_participant, "Participant B");
  assert.equal(varsA.proposal_id, "prop_ctx");
  assert.equal(varsA.agreement_version, "3");
  assert.match(varsA.unresolved_issues, /Never imply that you have spoken to/);
  assert.match(varsA.unresolved_issues, /Participant A/);
  assert.match(varsA.unresolved_issues, /Participant B/);

  const ctxB = buildMediatorContext({
    mode: "online_room",
    role: "b",
    rows,
    issueIndex: openIdx,
    version: 3,
    serverProposal: propA,
    localDraft: null,
    state: "incoming_proposal",
  });
  assert.equal(ctxB.nextActor, "Participant B");
  assert.deepEqual(ctxB.authorizedActions, [
    "accept_proposal",
    "counteroffer",
    "decline_proposal",
  ]);
});

test("online room handoff enforces proposal IDs, idempotency, simultaneous conflicts, counteroffers, withdraw, and decline", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pakka-handoff-"));
  const prev = process.env.PAKKA_ROOM_STORE_PATH;
  process.env.PAKKA_ROOM_STORE_PATH = join(dir, "rooms.json");
  t.after(() => {
    if (prev) process.env.PAKKA_ROOM_STORE_PATH = prev;
    else delete process.env.PAKKA_ROOM_STORE_PATH;
    rmSync(dir, { recursive: true, force: true });
  });

  const {
    room: { id },
    token: tokA,
  } = await createLiveRoom("Handoff Test");
  const { token: tokB } = await joinLiveRoom(id);
  await submitToLiveRoom(id, tokA, { text: "A account ₹50,000 + GST", language: "en" });
  await submitToLiveRoom(id, tokB, { text: "B account ₹50,000 incl GST", language: "en" });
  const seeded = await loadRoom(id);
  seeded.comparison = comparison;
  seeded.rows = rows.map((r) => ({ ...r }));
  seeded.phase = "reviewing";
  await saveRoom(seeded);

  const call = (action: string, token: string, body: unknown) =>
    route(
      new Request(`https://example.org/api/rooms/${id}/${action}`, {
        method: "POST",
        headers: {
          origin: "https://example.org",
          host: "example.org",
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id, action }) },
    );

  // 1. Simultaneous competing proposals from A and B on v1: exactly one wins!
  const race = await Promise.all([
    call("send_proposal", tokA, {
      index: openIdx,
      value: "₹50,000 + 18% GST",
      expectedVersion: 1,
      expectedProposalId: null,
      idempotencyKey: "mut_race_a_1",
    }),
    call("send_proposal", tokB, {
      index: openIdx,
      value: "₹50,000 including GST",
      expectedVersion: 1,
      expectedProposalId: null,
      idempotencyKey: "mut_race_b_1",
    }),
  ]);
  const statuses = race.map((r) => r.status).sort();
  assert.deepEqual(statuses, [200, 409]);

  const loserRes = race.find((r) => r.status === 409)!;
  const loserJson = await loserRes.json();
  assert.equal(loserJson.code, "concurrent_proposal");
  assert.ok(loserJson.room?.proposal?.id);

  const winnerRes = race.find((r) => r.status === 200)!;
  const winnerJson = await winnerRes.json();
  const winnerRole: "a" | "b" = winnerJson.proposal.by;
  const winnerTok = winnerRole === "a" ? tokA : tokB;
  const otherTok = winnerRole === "a" ? tokB : tokA;
  const winnerKey = winnerRole === "a" ? "mut_race_a_1" : "mut_race_b_1";
  const prop1 = winnerJson.proposal;
  assert.equal(prop1.approvals[winnerRole], true);
  assert.equal(prop1.approvals[winnerRole === "a" ? "b" : "a"], false);
  assert.equal(winnerJson.rows[openIdx].value, ""); // locking != mutual agreement!

  // 2. Duplicate send_proposal with same idempotencyKey returns deduplicated 200.
  const replay = await (
    await call("send_proposal", winnerTok, {
      index: openIdx,
      value: prop1.value,
      expectedVersion: 1,
      expectedProposalId: null,
      idempotencyKey: winnerKey,
    })
  ).json();
  assert.equal(replay.deduplicated, true);
  assert.equal(replay.version, winnerJson.version);

  // 3. Recipient cannot withdraw sender's proposal.
  const badWithdraw = await call("withdraw", otherTok, {
    expectedVersion: winnerJson.version,
    proposalId: prop1.id,
  });
  assert.equal(badWithdraw.status, 409);
  assert.equal((await badWithdraw.json()).code, "not_sender");

  // 4. Stale approval with mismatched proposalId fails closed with latest room state.
  const staleApprove = await call("approve", otherTok, {
    expectedVersion: winnerJson.version,
    proposalId: "prop_wrong_id",
  });
  assert.equal(staleApprove.status, 409);
  const staleJson = await staleApprove.json();
  assert.equal(staleJson.code, "stale_proposal");
  assert.equal(staleJson.room.proposal.id, prop1.id);

  // 5. Recipient counteroffers — atomically replaces prop1 and reverses roles!
  const counterRes = await call("send_proposal", otherTok, {
    index: openIdx,
    value: "₹54,000 all-inclusive of GST",
    expectedVersion: winnerJson.version,
    expectedProposalId: prop1.id,
    idempotencyKey: "mut_counter_1",
  });
  assert.equal(counterRes.status, 200);
  const counterJson = await counterRes.json();
  assert.equal(counterJson.outcome, "counteroffer_sent");
  assert.equal(counterJson.proposal.inReplyTo, prop1.id);
  assert.equal(counterJson.proposal.by, winnerRole === "a" ? "b" : "a");
  assert.equal(counterJson.lastEvent.type, "counteroffer_sent");

  // 6. Sender of counteroffer withdraws it -> other side sees withdrawn, approve fails 409!
  const withdrawnRes = await call("withdraw", otherTok, {
    expectedVersion: counterJson.version,
    proposalId: counterJson.proposal.id,
    idempotencyKey: "mut_withdraw_1",
  });
  assert.equal(withdrawnRes.status, 200);
  const withdrawnJson = await withdrawnRes.json();
  assert.equal(withdrawnJson.proposal, null);
  assert.equal(withdrawnJson.lastEvent.type, "proposal_withdrawn");

  const lateApprove = await call("approve", winnerTok, {
    expectedVersion: counterJson.version,
    proposalId: counterJson.proposal.id,
  });
  assert.equal(lateApprove.status, 409);
  assert.equal((await lateApprove.json()).code, "proposal_withdrawn");

  // 7. Send fresh proposal -> recipient declines without counteroffer -> clears cleanly.
  const freshRes = await (
    await call("send_proposal", tokA, {
      index: openIdx,
      value: "₹52,000 incl GST",
      expectedVersion: withdrawnJson.version,
      expectedProposalId: null,
      idempotencyKey: "mut_fresh_1",
    })
  ).json();
  const declineRes = await (
    await call("decline", tokB, {
      expectedVersion: freshRes.version,
      proposalId: freshRes.proposal.id,
      idempotencyKey: "mut_decline_1",
    })
  ).json();
  assert.equal(declineRes.proposal, null);
  assert.equal(declineRes.lastEvent.type, "proposal_declined");

  // 8. Final mutual acceptance on the same proposal ID commits once, idempotent on replay.
  const finalProp = await (
    await call("send_proposal", tokA, {
      index: openIdx,
      value: "₹55,000 including GST",
      expectedVersion: declineRes.version,
      expectedProposalId: null,
      idempotencyKey: "mut_final_prop",
    })
  ).json();
  const accepted = await (
    await call("approve", tokB, {
      expectedVersion: finalProp.version,
      proposalId: finalProp.proposal.id,
      idempotencyKey: "mut_accept_final",
    })
  ).json();
  assert.equal(accepted.outcome, "apply");
  assert.equal(accepted.proposal, null);
  assert.equal(accepted.rows[openIdx].value, "₹55,000 including GST");
  assert.equal(accepted.lastEvent.type, "proposal_accepted");

  const dupAccept = await (
    await call("approve", tokB, {
      expectedVersion: finalProp.version,
      proposalId: finalProp.proposal.id,
      idempotencyKey: "mut_accept_final",
    })
  ).json();
  assert.equal(dupAccept.deduplicated, true);
  assert.equal(dupAccept.version, accepted.version);
  assert.equal(dupAccept.history.length, accepted.history.length);
});

test("legacy proposals without id or version are normalized safely", () => {
  const legacy = normalizeProposal(
    { index: 0, value: "₹5,000", by: "a", approvals: { a: true, b: false } },
    4,
  );
  assert.ok(legacy);
  assert.equal(legacy.id, "legacy-v4-0");
  assert.equal(legacy.version, 4);
  assert.deepEqual(legacy.approvals, { a: true, b: false });
  assert.equal(normalizeProposal(null, 1), null);
});

test("handoffUI covers all 11 languages without empty or misleading phrases", () => {
  assert.equal(languageIds.length, 11);
  for (const lang of languageIds) {
    const dict = handoffUI[lang];
    assert.ok(dict);
    for (const [k, v] of Object.entries(dict)) {
      if (typeof v === "string") {
        assert.ok(v.trim().length > 0, `handoffUI.${lang}.${k}`);
        assert.doesNotMatch(v, /check with|spoke to|talked to/i);
      }
    }
    if (lang !== "en") {
      assert.notEqual(dict.acceptProposal, handoffUI.en.acceptProposal);
      assert.notEqual(dict.withdrawProposal, handoffUI.en.withdrawProposal);
      assert.notEqual(dict.suggestChange, handoffUI.en.suggestChange);
    }
  }
});

test("decide supports local turn-taking backward compatibility and rejects mismatched proposalId", () => {
  const draft = decide(rows, null, "a", {
    action: "update",
    index: openIdx,
    value: "₹50,000",
  });
  assert.ok(draft.ok);
  const bad = decide(rows, draft.proposal, "b", {
    action: "approve",
    proposalId: "prop_stale",
  });
  assert.equal(bad.ok, false);
  if (!bad.ok) assert.equal(bad.code, "stale_proposal");
});
