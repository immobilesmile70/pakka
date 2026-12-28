import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  classifyValueState,
  compareDeterministic,
  isGenericQuestion,
  parseMoney,
  parseQuantity,
  verifyExcerpt,
} from "../lib/analysis";
import {
  applyAuditFlags,
  coalesceRows,
  compare,
  mergeDecision,
  normalize,
  recoverMissingEvidence,
} from "../lib/compare";
import { canAutoAccept, issues } from "../lib/summary";
import { decide } from "../lib/resolution";
import {
  createLiveRoom,
  joinLiveRoom,
  submitToLiveRoom,
} from "../lib/rooms";
import { POST as roomAction } from "../app/api/rooms/[id]/[action]/route";

function mockSarvamKey(t: test.TestContext) {
  const prev = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "synthetic-regression-test-key";
  t.after(() => {
    if (prev === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = prev;
  });
}

function chatResponse(payload: unknown) {
  return Response.json({
    choices: [{ message: { content: JSON.stringify(payload) } }],
  });
}

function withTempRoomStore(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "pakka-reg-"));
  const prevPath = process.env.PAKKA_ROOM_STORE_PATH;
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevKvUrl = process.env.KV_REST_API_URL;
  const prevKvTok = process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  process.env.PAKKA_ROOM_STORE_PATH = join(dir, "rooms.json");
  t.after(() => {
    if (prevPath !== undefined) process.env.PAKKA_ROOM_STORE_PATH = prevPath;
    else delete process.env.PAKKA_ROOM_STORE_PATH;
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
    if (prevKvTok !== undefined) process.env.KV_REST_API_TOKEN = prevKvTok;
    rmSync(dir, { recursive: true, force: true });
  });
}

test("semantic value states stay distinct across agreement categories", () => {
  assert.equal(classifyValueState(""), "unstated");
  assert.equal(classifyValueState("Not stated"), "unstated");
  assert.equal(classifyValueState("N/A"), "unstated");
  assert.equal(classifyValueState("3 months"), "stated_value");
  assert.equal(classifyValueState("No fixed date to return it"), "explicit_absence");
  assert.equal(classifyValueState("No warranty"), "explicit_absence");
  assert.equal(classifyValueState("Non-refundable"), "explicit_absence");
  assert.equal(classifyValueState("No lock-in period"), "explicit_absence");
  assert.equal(classifyValueState("koi fixed date nahi"), "explicit_absence");
  assert.equal(classifyValueState("कोई तय तारीख नहीं"), "explicit_absence");
  assert.equal(classifyValueState("Repay whenever possible"), "flexible_undecided");
  assert.equal(classifyValueState("Flexible timing"), "flexible_undecided");
  assert.equal(classifyValueState("jab ho sake"), "flexible_undecided");
  assert.equal(classifyValueState("around ₹10,000"), "ambiguous");
  assert.equal(classifyValueState("billed at actuals"), "ambiguous");
  // "no extra GST" affirms inclusive pricing rather than an absent term.
  assert.equal(classifyValueState("₹50,000, no extra GST"), "stated_value");
});

test("exact reported lending conflict matrix and universal category reasoning", () => {
  // Exact lending deal amounts
  const amount = compareDeterministic({
    topic: "Loan amount",
    a: "₹10,000",
    b: "10 thousand rupees",
  });
  assert.equal(amount.status, "aligned");

  const wordAmount = compareDeterministic({
    topic: "Loan amount",
    a: "₹10,000",
    b: "ten thousand rupees",
  });
  assert.equal(wordAmount.status, "aligned");

  // Exact lending repayment conflict
  const repayment = compareDeterministic({
    topic: "Repayment timing",
    a: "Within 3 months",
    b: "No fixed date to return it",
  });
  assert.equal(repayment.status, "conflicting");
  assert.equal(repayment.stateA, "stated_value");
  assert.equal(repayment.stateB, "explicit_absence");
  assert.match(repayment.reason ?? "", /3 months/i);
  assert.match(repayment.reason ?? "", /no fixed date/i);
  assert.ok(repayment.question && !isGenericQuestion(repayment.question));

  // Near-equivalent duration: ask only if exact precision matters
  const monthsVsDays = compareDeterministic({
    topic: "Repayment timing",
    a: "Within 3 months",
    b: "Within 90 days",
  });
  assert.equal(monthsVsDays.status, "needs_confirmation");
  assert.match(monthsVsDays.reason ?? "", /calendar|exact day/i);

  // Truly unmentioned vs stated
  const missing = compareDeterministic({
    topic: "Repayment timing",
    a: "Within 3 months",
    b: "",
  });
  assert.equal(missing.status, "missing");
  assert.equal(missing.stateB, "unstated");

  // Compatible open-ended phrasing
  const openEnded = compareDeterministic({
    topic: "Repayment timing",
    a: "No fixed date",
    b: "Repay whenever possible",
  });
  assert.equal(openEnded.status, "ambiguous");
  assert.equal(openEnded.stateA, "explicit_absence");
  assert.equal(openEnded.stateB, "flexible_undecided");
  assert.match(openEnded.reason ?? "", /no fixed date/i);
  assert.match(openEnded.reason ?? "", /whenever possible/i);

  // Both explicitly agree on no fixed condition
  const bothAbsent = compareDeterministic({
    topic: "Repayment timing",
    a: "No fixed date",
    b: "No fixed deadline",
  });
  assert.equal(bothAbsent.status, "aligned");

  // Universal contradictions across warranties, cancellation, late fees, revisions, notice, lock-in, materials
  const conflictPairs: [string, string, string][] = [
    ["Deadline", "Within 3 months", "Whenever possible"],
    ["Warranty", "6-month warranty", "No warranty"],
    ["Late fee", "₹500 late fee per week", "No late fee"],
    ["Cancellation", "Full refund on 7-day cancellation", "No refund on cancellation"],
    ["Revisions", "2 revision rounds", "No revisions included"],
    ["Notice period", "30 days notice required", "No notice required"],
    ["Lock-in period", "6 months lock-in", "No lock-in period"],
    ["Materials", "Paint and putty materials billed at actuals", "All materials included"],
    ["Materials", "Paint and putty materials billed at actuals", "All materials including Asian Paints Royale"],
    ["Price", "₹10,000", "₹12,000"],
    ["Responsibilities", "Buyer pays transport", "Transport included"],
    ["Delivery", "Home delivery included", "Pickup only at the store"],
  ];
  for (const [topic, a, b] of conflictPairs) {
    const det = compareDeterministic({ topic, a, b });
    assert.equal(det.status, "conflicting", `${topic}: "${a}" vs "${b}"`);
  }
});

test("English, Hindi, Hinglish, and paraphrased equivalents normalize reliably", () => {
  assert.equal(parseMoney("10 हजार रुपये")?.amount, 10000);
  assert.equal(parseMoney("दस हजार रुपये")?.amount, 10000);
  assert.equal(parseMoney("10,000 रु.")?.amount, 10000);
  assert.equal(parseMoney("ten thousand rupees")?.amount, 10000);
  assert.equal(parseQuantity("two rounds of edits")?.unit, "revision");
  assert.equal(parseQuantity("two rounds of edits")?.count, 2);

  assert.equal(
    compareDeterministic({ topic: "Amount", a: "₹10,000", b: "दस हजार रुपये" }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({ topic: "Timeline", a: "3 months", b: "3 महीने" }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({ topic: "Timeline", a: "3 months", b: "तीन महीने" }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({ topic: "Timeline", a: "3 months", b: "koi fixed date nahi" }).status,
    "conflicting",
  );
  assert.equal(
    compareDeterministic({ topic: "Timeline", a: "3 months", b: "कोई तय तारीख नहीं" }).status,
    "conflicting",
  );
  assert.equal(
    compareDeterministic({ topic: "Timeline", a: "3 months", b: "jab ho sake" }).status,
    "conflicting",
  );
  assert.equal(
    compareDeterministic({ topic: "Timeline", a: "No fixed date", b: "jab possible ho" }).status,
    "ambiguous",
  );
  assert.equal(
    compareDeterministic({
      topic: "Revisions",
      a: "Client gets two rounds of revisions.",
      b: "Two revision rounds included for the client.",
    }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({
      topic: "Revisions",
      a: "Total includes 2 rounds of edits.",
      b: "2 revisions are included.",
    }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({
      topic: "Delivery",
      a: "Shipping is free.",
      b: "Delivery charges are included in the price.",
    }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({
      topic: "Pickup",
      a: "Buyer will collect the order from our shop.",
      b: "Pickup only at the store.",
    }).status,
    "aligned",
  );
  assert.equal(
    compareDeterministic({
      topic: "Travel expenses",
      a: "We'll cover reasonable travel costs.",
      b: "Travel reimbursed at actuals.",
    }).status,
    "ambiguous",
  );
});

test("verifyExcerpt preserves original text across NFC, smart quotes, dashes, and danda while rejecting fabrications", () => {
  assert.equal(
    verifyExcerpt("Fee is \u201C₹10,000\u201D — return in 3 months.", '"₹10,000" - return in 3 months'),
    "\u201C₹10,000\u201D — return in 3 months",
  );
  assert.equal(
    verifyExcerpt("किराया ₹12,000 प्रति माह है।", "किराया ₹12,000 प्रति माह है"),
    "किराया ₹12,000 प्रति माह है",
  );
  assert.equal(
    verifyExcerpt("I lend 10,000 rupees. He returns it in 3 months.", "No fixed date to return it"),
    "",
  );
});

test("coalesceRows merges complementary split rows on the same topic without losing evidence", () => {
  const merged = coalesceRows([
    {
      topic: "Loan amount",
      category: "pricing",
      a: "INR 10000",
      b: "INR 10000",
      sourceExcerptA: "10,000 rupees",
      sourceExcerptB: "10,000 rupees",
    },
    {
      topic: "Return timing",
      category: "deadline",
      a: "3 months",
      b: "",
      stateA: "stated_value",
      stateB: "unstated",
      sourceExcerptA: "He returns it in 3 months",
      sourceExcerptB: "",
    },
    {
      topic: "Repayment timing",
      category: "deadline",
      a: "",
      b: "No fixed date to return it",
      stateA: "unstated",
      stateB: "explicit_absence",
      sourceExcerptA: "",
      sourceExcerptB: "No fixed date to return it",
    },
  ]);
  assert.equal(merged.length, 2);
  assert.equal(merged[1].a, "3 months");
  assert.equal(merged[1].b, "No fixed date to return it");
  assert.equal(merged[1].stateA, "stated_value");
  assert.equal(merged[1].stateB, "explicit_absence");
  assert.equal(merged[1].sourceExcerptA, "He returns it in 3 months");
  assert.equal(merged[1].sourceExcerptB, "No fixed date to return it");
});

test("compare() recovers Bug B when first extraction leaves 'No fixed date' blank, and surfaces conflict in mediator issues", async (t) => {
  mockSarvamKey(t);
  let chatCalls = 0;
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    const href = String(url);
    if (href.includes("/chat/completions")) {
      chatCalls++;
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        model: string;
        messages: { content: string }[];
      };
      // Call 1: 105B initial extraction drops B's "No fixed date to return it"
      if (chatCalls === 1) {
        return chatResponse({
          terms: [
            {
              topic: "Loan amount",
              category: "pricing",
              a: "INR 10000",
              b: "INR 10000",
              stateA: "stated_value",
              stateB: "stated_value",
              sourceExcerptA: "I lend 10,000 rupees",
              sourceExcerptB: "He gave me 10,000 rupees",
              explanation: "Both state ₹10,000.",
              question: "Is ₹10,000 agreed?",
            },
            {
              topic: "Return timing",
              category: "deadline",
              a: "3 months",
              b: "",
              stateA: "stated_value",
              stateB: "unstated",
              sourceExcerptA: "He returns it in 3 months",
              sourceExcerptB: "",
              explanation: "Participant B did not mention a deadline.",
              question: "What should both parties agree on for Return timing?",
            },
          ],
        });
      }
      // Call 2: Targeted recovery checks B's full text and recovers explicit absence!
      if (body.messages[0].content.includes("Check each empty cell")) {
        return chatResponse({
          recoveries: [
            {
              index: 1,
              found: true,
              value: "No fixed date to return it",
              state: "explicit_absence",
              sourceExcerpt: "No fixed date to return it",
            },
          ],
        });
      }
      // Call 3: GLM audit returns clean
      return chatResponse({ flags: [] });
    }
    // Prism returns ambiguous — deterministic conflict MUST win!
    return Response.json({
      answers: {
        t0: { type: "choice", choice: "aligned", confidence: 0.96 },
        t1: { type: "choice", choice: "ambiguous", confidence: 0.7 },
      },
    });
  });

  const result = await compare({
    a: { text: "I lend 10,000 rupees. He returns it in 3 months.", language: "en" },
    b: { text: "He gave me 10,000 rupees. No fixed date to return it.", language: "en" },
  });

  assert.equal(result.meta.recoveryStatus, "recovered");
  assert.equal(result.terms[0].status, "aligned");
  assert.equal(result.terms[1].status, "conflicting");
  assert.equal(result.terms[1].b, "No fixed date to return it");
  assert.equal(result.terms[1].stateB, "explicit_absence");
  assert.equal(result.terms[1].sourceExcerptB, "No fixed date to return it");
  assert.equal(isGenericQuestion(result.terms[1].question), false);
  assert.match(result.terms[1].question, /3 months/i);
  assert.match(result.terms[1].question, /no fixed date/i);
  assert.equal(canAutoAccept(result.terms[1]), false);

  const voiceBrief = issues(
    result.terms.map((term) => ({ ...term, value: canAutoAccept(term) ? term.a : "" })),
  );
  assert.match(voiceBrief, /conflicting/);
  assert.match(voiceBrief, /No fixed date to return it/);
  assert.match(voiceBrief, /3 months/);
});

test("recoverMissingEvidence recovers painting deal terms inside transcripts/OCR text and rejects cross-side borrowing", async () => {
  const sources = {
    a: {
      text: "Document extract:\n2BHK painting quotation. Asian Paints Royale emulsion, 2 coats. Total ₹1,20,000. Finish before 15 Nov.",
      language: "en" as const,
    },
    b: {
      text: "We agreed ₹1,20,000 for 2BHK painting, 3 coats, finish in 3 weeks. Post-work cleanup included.",
      language: "en" as const,
    },
  };
  const { rows, recoveryStatus } = await recoverMissingEvidence(
    sources,
    [
      {
        topic: "Paint brand",
        category: "scope",
        a: "",
        b: "",
        sourceExcerptA: "",
        sourceExcerptB: "",
      },
      {
        topic: "Coats",
        category: "scope",
        a: "",
        b: "3 coats",
        sourceExcerptA: "",
        sourceExcerptB: "3 coats",
      },
      {
        topic: "Post-work cleanup",
        category: "scope",
        a: "",
        b: "Post-work cleanup included",
        sourceExcerptA: "",
        sourceExcerptB: "Post-work cleanup included",
      },
    ],
    async () =>
      ({
        recoveries: [
          {
            index: 1,
            found: true,
            value: "2 coats",
            state: "stated_value",
            sourceExcerpt: "2 coats",
          },
          {
            // Hallucinated / borrowed from B! Must be rejected because A's text lacks it!
            index: 2,
            found: true,
            value: "Post-work cleanup included",
            state: "stated_value",
            sourceExcerpt: "Post-work cleanup included",
          },
        ],
      }) as never,
  );
  assert.equal(recoveryStatus, "recovered");
  assert.equal(rows[1].a, "2 coats");
  assert.equal(rows[1].sourceExcerptA, "2 coats");
  assert.equal(rows[2].a, ""); // Cross-side borrowing blocked!
  assert.equal(rows[2].sourceExcerptA, "");
});

test("complete agreements skip recovery pass (zero redundant API calls)", async () => {
  let called = false;
  const { recoveryStatus } = await recoverMissingEvidence(
    {
      a: { text: "₹10,000, 3 months.", language: "en" },
      b: { text: "₹10,000, no fixed date.", language: "en" },
    },
    [
      { topic: "Amount", a: "INR 10000", b: "INR 10000" },
      { topic: "Repayment", a: "3 months", b: "No fixed date" },
    ],
    async () => {
      called = true;
      throw new Error("Should not call recovery when no cell is empty");
    },
  );
  assert.equal(called, false);
  assert.equal(recoveryStatus, "skipped");
});

test("audit omission flag upgrades a missing row to needs_confirmation with the review note", () => {
  const updated = applyAuditFlags(
    [
      {
        topic: "Return timing",
        category: "deadline",
        a: "3 months",
        b: "",
        sourceExcerptA: "returns it in 3 months",
        sourceExcerptB: "",
        status: "missing",
        confidence: 1,
        explanation: "Participant B did not mention Return timing.",
        question: "Confirm return timing.",
        decisionSource: "deterministic",
        matchedBy: ["presence:missing"],
      },
    ],
    [
      {
        topic: "Repayment timing",
        kind: "omission",
        severity: "high",
        affectedSide: "b",
        detail: "Participant B explicitly states no fixed date to return it.",
      },
    ],
  );
  assert.equal(updated[0].status, "needs_confirmation");
  assert.match(updated[0].explanation, /no fixed date/i);
  assert.ok(updated[0].reviewFlag);
});

test("malformed JSON retries cleanly, and Prism/Audit/Recovery outages still catch conflicts deterministically", async (t) => {
  mockSarvamKey(t);
  let calls = 0;
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request) => {
    const href = String(url);
    if (href.includes("/chat/completions")) {
      calls++;
      if (calls === 1) {
        // Malformed truncated JSON on first extraction attempt
        return Response.json({
          choices: [{ message: { content: "{bad json" } }],
        });
      }
      if (calls === 2) {
        // Valid JSON on retry
        return chatResponse({
          terms: [
            {
              topic: "Loan amount",
              category: "pricing",
              a: "INR 10000",
              b: "INR 10000",
              stateA: "stated_value",
              stateB: "stated_value",
              sourceExcerptA: "10,000 rupees",
              sourceExcerptB: "10,000 rupees",
              explanation: "Both state ₹10,000.",
              question: "Confirm ₹10,000?",
            },
            {
              topic: "Repayment timing",
              category: "deadline",
              a: "3 months",
              b: "No fixed date to return it",
              stateA: "stated_value",
              stateB: "explicit_absence",
              sourceExcerptA: "returns it in 3 months",
              sourceExcerptB: "No fixed date to return it",
              explanation: "Conflict on return date.",
              question: "What should both parties agree on for Repayment timing?",
            },
          ],
        });
      }
      // GLM Audit fails with 503
      return Response.json({ error: "upstream outage" }, { status: 503 });
    }
    // Prism fails with 503
    return Response.json({ error: "prism outage" }, { status: 503 });
  });

  const res = await compare({
    a: { text: "I lend 10,000 rupees. He returns it in 3 months.", language: "en" },
    b: { text: "He gave me 10,000 rupees. No fixed date to return it.", language: "en" },
  });
  assert.equal(res.meta.auditStatus, "unavailable");
  assert.equal(res.meta.prismStatus, "unavailable");
  assert.equal(res.meta.recoveryStatus, "skipped");
  assert.equal(res.terms[0].status, "aligned");
  assert.equal(res.terms[1].status, "conflicting");
  assert.equal(isGenericQuestion(res.terms[1].question), false);
});

test("online blind room compare route preserves conflict classifications and single-device decide requires dual approval", async (t) => {
  mockSarvamKey(t);
  withTempRoomStore(t);

  t.mock.method(globalThis, "fetch", async (url: string | URL | Request) => {
    if (String(url).includes("/chat/completions")) {
      return chatResponse({
        terms: [
          {
            topic: "Loan amount",
            category: "pricing",
            a: "INR 10000",
            b: "INR 10000",
            stateA: "stated_value",
            stateB: "stated_value",
            sourceExcerptA: "10,000 rupees",
            sourceExcerptB: "10,000 rupees",
            explanation: "Both sides agree on ₹10,000.",
            question: "Confirm ₹10,000?",
          },
          {
            topic: "Return timing",
            category: "deadline",
            a: "3 months",
            b: "",
            stateA: "stated_value",
            stateB: "unstated",
            sourceExcerptA: "He returns it in 3 months",
            sourceExcerptB: "",
            explanation: "A says 3 months.",
            question: "What timing?",
          },
          {
            topic: "Repayment timing",
            category: "deadline",
            a: "",
            b: "No fixed date to return it",
            stateA: "unstated",
            stateB: "explicit_absence",
            sourceExcerptA: "",
            sourceExcerptB: "No fixed date to return it",
            explanation: "B says no fixed date.",
            question: "What timing?",
          },
        ],
        flags: [],
      });
    }
    return Response.json({
      answers: {
        t0: { type: "choice", choice: "aligned", confidence: 0.95 },
        t1: { type: "choice", choice: "conflicting", confidence: 0.92 },
      },
    });
  });

  const { room, token: tokA } = await createLiveRoom("Lending Check");
  const { token: tokB } = await joinLiveRoom(room.id);
  await submitToLiveRoom(room.id, tokA, {
    text: "I lend 10,000 rupees. He returns it in 3 months.",
    language: "en",
  });
  await submitToLiveRoom(room.id, tokB, {
    text: "He gave me 10,000 rupees. No fixed date to return it.",
    language: "en",
  });

  const cmpRes = await roomAction(
    new Request(`https://example.org/api/rooms/${room.id}/compare`, {
      method: "POST",
      headers: {
        origin: "https://example.org",
        host: "example.org",
        Authorization: `Bearer ${tokA}`,
      },
    }),
    { params: Promise.resolve({ id: room.id, action: "compare" }) },
  );
  assert.equal(cmpRes.status, 200);
  const cmpJson = await cmpRes.json();
  assert.equal(cmpJson.rows.length, 2);
  assert.equal(cmpJson.rows[0].status, "aligned");
  assert.equal(cmpJson.rows[0].value, "INR 10000");
  assert.equal(cmpJson.rows[1].status, "conflicting");
  assert.equal(cmpJson.rows[1].value, "");
  assert.equal(cmpJson.rows[1].b, "No fixed date to return it");

  // Single-device compromise resolution still requires explicit approval from both A and B.
  const prop = decide(cmpJson.rows, null, "a", {
    action: "update",
    index: 1,
    value: "Repay within 6 months",
    confirmSend: true,
    version: 2,
  });
  assert.ok(prop.ok);
  const half = decide(cmpJson.rows, prop.proposal, "a", { action: "approve" });
  assert.ok(half.ok && half.action === "await_other");
  const settled = decide(cmpJson.rows, half.proposal, "b", { action: "approve" });
  assert.ok(settled.ok && settled.action === "apply");
  assert.equal(settled.rows[1].value, "Repay within 6 months");
});

test("mergeDecision guards aligned terms lacking verbatim excerpts and preserves specific conflict narratives", () => {
  const unverified = mergeDecision({
    term: {
      topic: "Loan amount",
      a: "INR 10000",
      b: "INR 10000",
      sourceExcerptA: "10,000 rupees",
      sourceExcerptB: "",
    },
    det: compareDeterministic({ topic: "Loan amount", a: "INR 10000", b: "INR 10000" }),
    prism: { choice: "aligned", confidence: 0.99 },
  });
  assert.equal(unverified.status, "needs_confirmation");
  assert.equal(canAutoAccept(unverified), false);

  // Placeholder words like "unstated" or "Not stated" normalize cleanly to ""
  const normalized = normalize([
    { topic: "Repayment", a: "3 months", b: "unstated" },
    { topic: "Warranty", a: "Not stated", b: "1 year" },
  ]);
  assert.equal(normalized[0].b, "");
  assert.equal(normalized[1].a, "");
});
