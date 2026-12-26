import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { calculate, decide, nextIssue } from "../lib/resolution";
import { DEMO_SCENARIOS } from "../lib/demo-scenarios";
import { languageIds } from "../lib/languages";
import { UI } from "../lib/ui";
import { EXTRA_UI } from "../lib/ui-extra";
import { guideUI } from "../lib/guide-ui";
import { dialogUI } from "../lib/dialog-ui";
import {
  createLiveRoom,
  joinLiveRoom,
  submitToLiveRoom,
  initialRowsFromComparison,
  loadRoom,
  saveRoom,
} from "../lib/rooms";
import { POST as route } from "../app/api/rooms/[id]/[action]/route";
import { POST as guide } from "../app/api/mediation/guide/route";

const comparison = DEMO_SCENARIOS[0].snapshot!;
const rows = initialRowsFromComparison(comparison);
const index = nextIssue(rows)!;
const value = "₹50,000 + 18% GST";

test("GST calculation requires an explicit exclusive rate and amount", () => {
  assert.equal(calculate(value)?.total, "₹59,000");
  assert.equal(calculate("₹50,000 inclusive of 18% GST"), undefined);
  assert.equal(calculate("₹50,000 plus GST"), undefined);
  assert.equal(calculate("18% GST extra"), undefined);
});

test("an agreement requires two distinct approvals on the same wording", () => {
  const draft = decide(rows, null, "a", { action: "update", index, value });
  assert.ok(draft.ok && draft.proposal);
  assert.deepEqual(draft.proposal.approvals, { a: false, b: false });
  const first = decide(rows, draft.proposal, "b", { action: "approve" });
  assert.ok(first.ok && first.action === "await_other");
  assert.deepEqual(
    decide(rows, first.proposal, "b", { action: "approve" }),
    first,
  );
  const revised = decide(rows, first.proposal, "a", {
    action: "update",
    index,
    value: "₹51,000 including GST",
  });
  assert.ok(revised.ok && revised.proposal);
  assert.deepEqual(revised.proposal.approvals, { a: false, b: false });
  assert.equal(decide(rows, null, "a", { action: "approve" }).ok, false);
  const result = decide(rows, first.proposal, "a", { action: "approve" });
  assert.ok(result.ok && result.action === "apply");
  assert.equal(rows[index].value, "");
  assert.equal(result.rows[index].value, value);
  assert.notEqual(result.next, index);
});

test("live decisions use authenticated roles and fail closed on concurrent or stale writes", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pakka-review-"));
  const prev = process.env.PAKKA_ROOM_STORE_PATH;
  process.env.PAKKA_ROOM_STORE_PATH = join(dir, "store.json");
  t.after(() => {
    if (prev) process.env.PAKKA_ROOM_STORE_PATH = prev;
    else delete process.env.PAKKA_ROOM_STORE_PATH;
    rmSync(dir, { recursive: true, force: true });
  });
  const {
    room: { id },
    token: a,
  } = await createLiveRoom("Synthetic");
  const { token: b } = await joinLiveRoom(id);
  const request = (token: string, body: unknown) =>
    new Request("https://example.org/api/rooms/" + id, {
      method: "POST",
      headers: {
        origin: "https://example.org",
        host: "example.org",
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
  const action = (name: string, token: string, body: unknown) =>
    route(request(token, body), {
      params: Promise.resolve({ id, action: name }),
    });
  await submitToLiveRoom(id, a, {
    text: "hidden synthetic wording",
    language: "en",
  });
  const early = await guide(
    request(b, {
      stage: "resolve",
      room: id,
      text: "Read all terms",
      index,
      language: "en",
      version: 1,
    }),
  );
  assert.equal(early.status, 409);
  assert.doesNotMatch(await early.text(), /hidden synthetic/);
  assert.equal(
    (await action("review-notes", b, { expectedVersion: 1, reviewed: true }))
      .status,
    409,
  );
  await submitToLiveRoom(id, b, { text: "Other account", language: "en" });
  const original = await loadRoom(id);
  const stale = await loadRoom(id);
  Object.assign(original, { comparison, rows, phase: "reviewing" });
  await saveRoom(original);
  await assert.rejects(() => saveRoom(stale), /room changed/);
  const proposal = { index, value, expectedVersion: 1 };
  const saved = await (await action("update", a, proposal)).json();
  assert.equal(saved.rows[index].value, "");
  assert.equal(saved.version, 2);
  assert.equal((await action("update", b, proposal)).status, 409);
  assert.equal(
    (await action("approve", a, { role: "b", expectedVersion: 2 })).status,
    400,
  );
  assert.equal(
    (await action("confirm", b, { agreed: true, version: 2 })).status,
    409,
  );
  for (let i = 0; i < 2; i++) {
    const pending = await (
      await action("approve", a, { expectedVersion: 2 })
    ).json();
    assert.equal(pending.outcome, "await_other");
    assert.equal(pending.rows[index].value, "");
  }
  const applied = await (
    await action("approve", b, { expectedVersion: 2 })
  ).json();
  assert.equal(applied.rows[index].value, value);
  assert.equal(applied.proposal, null);
  assert.equal(applied.version, 3);
  assert.equal(applied.history.length, 1);
  assert.equal(
    (await action("approve", b, { expectedVersion: 2 })).status,
    409,
  );
  const second = await action("update", b, {
    index,
    value: "₹60,000 including GST",
    expectedVersion: 3,
  });
  assert.equal(second.status, 200);
  const pair = await Promise.all(
    [a, b].map((token) => action("approve", token, { expectedVersion: 4 })),
  );
  assert.deepEqual(
    pair.map((r) => r.status),
    [200, 200],
  );
  const final = await loadRoom(id);
  assert.equal(final.rows[index].value, "₹60,000 including GST");
  assert.equal(final.version, 5);
  assert.equal(final.history.length, 2);
});

test("approving a base amount recalculates dependent financial impacts without mutating originals", () => {
  const rentalRows = [
    {
      topic: "Monthly rent",
      category: "pricing" as const,
      a: "INR 20000",
      b: "INR 25000",
      sourceExcerptA: "20000",
      sourceExcerptB: "25000",
      status: "conflicting" as const,
      confidence: 0.99,
      explanation: "Differs",
      question: "What rent?",
      decisionSource: "deterministic" as const,
      matchedBy: ["money:diff"],
      value: "",
    },
    {
      topic: "Security deposit",
      category: "deposit" as const,
      a: "3 months",
      b: "2 months",
      sourceExcerptA: "3 months",
      sourceExcerptB: "2 months",
      status: "conflicting" as const,
      confidence: 0.95,
      explanation: "Differs",
      question: "How many months?",
      decisionSource: "deterministic" as const,
      matchedBy: ["duration:diff"],
      value: "",
    },
  ];
  const prop = decide(rentalRows, null, "a", {
    action: "update",
    index: 0,
    value: "₹25,000 per month",
  });
  assert.ok(prop.ok && prop.proposal);
  const one = decide(rentalRows, prop.proposal, "a", { action: "approve" });
  assert.ok(one.ok && one.action === "await_other");
  const two = decide(rentalRows, one.proposal, "b", { action: "approve" });
  assert.ok(two.ok && two.action === "apply");
  assert.equal(two.rows[0].a, "INR 20000");
  assert.equal(two.rows[0].b, "INR 25000");
  assert.equal(two.rows[1].financialImpact?.amountDiff, 25000);
});

test("all 11 languages populate every dictionary without empty or missing entries", () => {
  assert.equal(languageIds.length, 11);
  for (const lang of languageIds) {
    assert.ok(UI[lang] && EXTRA_UI[lang] && guideUI[lang] && dialogUI[lang]);
    for (const [k, v] of Object.entries(UI[lang])) {
      if (typeof v === "string") assert.ok(v.trim().length > 0, `UI.${lang}.${k}`);
    }
    for (const [k, v] of Object.entries(EXTRA_UI[lang])) {
      if (typeof v === "string")
        assert.ok(v.trim().length > 0, `EXTRA_UI.${lang}.${k}`);
    }
    for (const [k, v] of Object.entries(guideUI[lang])) {
      if (typeof v === "string")
        assert.ok(v.trim().length > 0, `guideUI.${lang}.${k}`);
    }
    for (const [k, v] of Object.entries(dialogUI[lang])) {
      if (typeof v === "string")
        assert.ok(v.trim().length > 0, `dialogUI.${lang}.${k}`);
    }
    assert.equal(dialogUI[lang].techRoles.length, 11);
    assert.equal(dialogUI[lang].howSteps.length, 4);
    assert.equal(dialogUI[lang].privacyItems.length, 4);
    if (lang !== "en") {
      // Ensure key user-facing strings are localized rather than left as English
      assert.notEqual(guideUI[lang].room, guideUI.en.room, `guideUI.${lang}.room`);
      assert.notEqual(guideUI[lang].lock, guideUI.en.lock, `guideUI.${lang}.lock`);
      assert.notEqual(dialogUI[lang].medStartCall, dialogUI.en.medStartCall);
      assert.notEqual(dialogUI[lang].readDocument, dialogUI.en.readDocument);
      assert.notEqual(EXTRA_UI[lang].changeHistory, EXTRA_UI.en.changeHistory);
      assert.notEqual(EXTRA_UI[lang].evidenceSummary, EXTRA_UI.en.evidenceSummary);
    }
  }
});
