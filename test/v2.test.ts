import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  checkResolutionDraft,
  compareDeterministic,
  enrichFinancialImpacts,
  hasVagueMarker,
  parseDate,
  parseDuration,
  parseMoney,
  parsePercent,
  parseQuantity,
  parseTaxMode,
  verifyExcerpt,
} from "../lib/analysis";
import { applyAuditFlags, mergeDecision } from "../lib/compare";
import {
  createLiveRoom,
  joinLiveRoom,
  loadRoom,
  openEnvelope,
  requireAuthRole,
  sealEnvelope,
  sealedSubmissionPayload,
  serializeRoomForRole,
  submitToLiveRoom,
} from "../lib/rooms";
import { computeReceiptId } from "../lib/receipt";
import { canAutoAccept } from "../lib/summary";
import { GET as roomGet } from "../app/api/rooms/[id]/route";
import { POST as roomAction } from "../app/api/rooms/[id]/[action]/route";

test("deterministic money parser handles Indic scripts, Indian commas, lakh and k shorthand", () => {
  assert.equal(parseMoney("₹5,000")?.amount, 5000);
  assert.equal(parseMoney("INR 1,20,000")?.amount, 120000);
  assert.equal(parseMoney("Rs. 50k")?.amount, 50000);
  assert.equal(parseMoney("1.5 lakh rupees")?.amount, 150000);
  assert.equal(parseMoney("5000 টাকা")?.currency, "INR");
  assert.equal(parseMoney("5000 টাকা")?.amount, 5000);
  assert.equal(parseMoney("5000 രൂപ")?.amount, 5000);
  assert.equal(parseMoney("५००० रुपये")?.amount, 5000);
  assert.equal(parseMoney("$500")?.currency, "USD");
});

test("deterministic comparator distinguishes aligned, conflicting, missing, ambiguous, needs_confirmation", () => {
  // Exact match across currency notation
  const aligned = compareDeterministic({
    topic: "Price",
    a: "₹5,000",
    b: "INR 5000",
  });
  assert.equal(aligned.status, "aligned");

  // Monetary contradiction + grounded financial diff
  const diff = compareDeterministic({
    topic: "Price",
    a: "₹5,000",
    b: "Rs. 6,000",
  });
  assert.equal(diff.status, "conflicting");
  assert.equal(diff.financialImpact?.amountDiff, 1000);
  assert.equal(diff.financialImpact?.grounded, true);

  // Currency mismatch never compares raw digits
  const curr = compareDeterministic({
    topic: "Fee",
    a: "INR 500",
    b: "USD 500",
  });
  assert.equal(curr.status, "conflicting");

  // GST inclusive vs exclusive with EXPLICIT 18% rate
  const gstExplicit = compareDeterministic({
    topic: "Price & GST",
    a: "₹50,000 all-inclusive of GST",
    b: "₹50,000 plus 18% GST",
  });
  assert.equal(gstExplicit.status, "conflicting");
  assert.equal(gstExplicit.financialImpact?.amountDiff, 9000);

  // GST inclusive vs exclusive WITHOUT tax rate -> NEVER invents 18%!
  const gstNoRate = compareDeterministic({
    topic: "Price & GST",
    a: "₹50,000 inclusive of GST",
    b: "₹50,000 plus GST",
  });
  assert.equal(gstNoRate.status, "conflicting");
  assert.equal(gstNoRate.financialImpact, undefined);

  // Missing side -> ALWAYS missing
  const missing = compareDeterministic({
    topic: "IP rights",
    a: "",
    b: "Hand over Figma files",
  });
  assert.equal(missing.status, "missing");

  // Vague/ambiguous markers
  const vague = compareDeterministic({
    topic: "Deadline",
    a: "Delivery soon",
    b: "End of month",
  });
  assert.equal(vague.status, "ambiguous");
  assert.equal(hasVagueMarker("normal wear and tear"), true);
  assert.equal(hasVagueMarker("50k lagbhag"), true);

  // Calendar variance: 1 month vs 30 days -> needs_confirmation
  const cal = compareDeterministic({
    topic: "Notice period",
    a: "1 month",
    b: "30 days",
  });
  assert.equal(cal.status, "needs_confirmation");

  // Polarity conflicts
  assert.equal(
    compareDeterministic({
      topic: "Deposit",
      a: "Refundable deposit",
      b: "Non-refundable deposit",
    }).status,
    "conflicting",
  );
  assert.equal(
    compareDeterministic({
      topic: "Scope",
      a: "Turnkey with materials",
      b: "Labour-only",
    }).status,
    "conflicting",
  );

  // Quantities, percents, dates, durations
  assert.equal(parsePercent("50% advance"), 50);
  assert.equal(parseDuration("two weeks")?.exactDays, 14);
  assert.equal(parseQuantity("4 revisions")?.count, 4);
  assert.equal(parseDate("25 Dec 2026"), "2026-12-25");
  assert.equal(parseTaxMode("GST extra"), "exclusive");
});

test("cross-row financial impacts compute only from explicit aligned inputs", () => {
  const input: {
    topic: string;
    a: string;
    b: string;
    status: "aligned" | "conflicting";
    financialImpact?: import("../lib/analysis").FinancialImpact;
  }[] = [
    {
      topic: "Monthly rent",
      a: "INR 20,000",
      b: "INR 20,000",
      status: "aligned",
    },
    {
      topic: "Security deposit",
      a: "3 months",
      b: "2 months",
      status: "conflicting",
    },
    {
      topic: "Total fee",
      a: "INR 50,000",
      b: "INR 50,000",
      status: "aligned",
    },
    {
      topic: "Advance payment",
      a: "50% advance",
      b: "30% advance",
      status: "conflicting",
    },
  ];
  const enriched = enrichFinancialImpacts(input);
  assert.equal(enriched[1].financialImpact?.amountDiff, 20000);
  assert.equal(enriched[3].financialImpact?.amountDiff, 10000);
});

test("conservative merge never auto-accepts missing, low-confidence, or audit-flagged terms", () => {
  const missingMerged = mergeDecision({
    term: { topic: "Delivery", a: "Included", b: "" },
    det: compareDeterministic({ topic: "Delivery", a: "Included", b: "" }),
    prism: { choice: "aligned", confidence: 0.99 },
  });
  assert.equal(missingMerged.status, "missing");
  assert.equal(canAutoAccept(missingMerged), false);

  const lowConf = mergeDecision({
    term: { topic: "Support", a: "Email help", b: "Via email" },
    det: { matchedBy: [] },
    prism: { choice: "aligned", confidence: 0.58 },
  });
  assert.equal(lowConf.status, "needs_confirmation");
  assert.equal(canAutoAccept(lowConf), false);

  const flagged = applyAuditFlags(
    [
      {
        topic: "Price",
        category: "pricing",
        a: "INR 5000",
        b: "INR 5000",
        sourceExcerptA: "",
        sourceExcerptB: "",
        status: "aligned",
        confidence: 0.95,
        explanation: "Matches.",
        question: "Confirm?",
        decisionSource: "hybrid",
        matchedBy: ["money:exact"],
      },
    ],
    [
      {
        topic: "Price",
        kind: "error",
        severity: "high",
        affectedSide: "b",
        detail: "Participant B actually said 6000.",
      },
    ],
  );
  assert.equal(flagged[0].status, "needs_confirmation");
  assert.equal(canAutoAccept(flagged[0]), false);
});

test("source excerpt verification rejects hallucinated quotes", () => {
  assert.equal(
    verifyExcerpt("Total fee is ₹50,000 plus 18% GST.", "₹50,000 plus 18% GST"),
    "₹50,000 plus 18% GST",
  );
  assert.equal(
    verifyExcerpt("Total fee is ₹50,000 plus 18% GST.", "₹40,000 flat"),
    "",
  );
  assert.equal(
    checkResolutionDraft("Price", "₹50,000 plus GST", []).status,
    "needs_confirmation",
  );
  assert.equal(
    checkResolutionDraft("Deadline", "Soon", []).status,
    "ambiguous",
  );
});

test("sealed AES-256-GCM blind envelopes hide plaintext and reject tampering", (t) => {
  const prev = process.env.PAKKA_ROOM_SECRET;
  process.env.PAKKA_ROOM_SECRET = "test-secret-for-envelope-encryption-32bytes!";
  t.after(() => {
    if (prev) process.env.PAKKA_ROOM_SECRET = prev;
    else delete process.env.PAKKA_ROOM_SECRET;
  });
  const env = sealEnvelope("blind-submit", "ABCD1234", {
    roomId: "ABCD1234",
    role: "a",
    label: "Chair Deal",
    text: "SECRET_PRICE_5000_DO_NOT_LEAK",
    language: "en",
    lockedAt: new Date().toISOString(),
  });
  assert.equal(env.includes("SECRET_PRICE"), false);
  const opened = openEnvelope("blind-submit", env, sealedSubmissionPayload);
  assert.equal(opened.text, "SECRET_PRICE_5000_DO_NOT_LEAK");
  // Tamper payload
  const tampered = env.slice(0, -2) + (env.endsWith("AA") ? "BB" : "AA");
  assert.throws(() => openEnvelope("blind-submit", tampered, sealedSubmissionPayload));
  // Wrong purpose
  assert.throws(() => openEnvelope("shared-agreement", env, sealedSubmissionPayload));
});

test("live blind rooms isolate submissions server-side, reject unauthorized access, and invalidate stale confirmations", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "pakka-rooms-"));
  const prevPath = process.env.PAKKA_ROOM_STORE_PATH;
  process.env.PAKKA_ROOM_STORE_PATH = join(dir, "rooms.json");
  t.after(() => {
    if (prevPath) process.env.PAKKA_ROOM_STORE_PATH = prevPath;
    else delete process.env.PAKKA_ROOM_STORE_PATH;
    rmSync(dir, { recursive: true, force: true });
  });

  const { room: roomA, token: tokenA } = await createLiveRoom("Website Deal");
  const { token: tokenB } = await joinLiveRoom(roomA.id);

  // Second join must be blocked (seat B taken)
  await assert.rejects(() => joinLiveRoom(roomA.id), /already joined/);

  // A submits and locks
  await submitToLiveRoom(roomA.id, tokenA, {
    text: "PRIVATE_A_50000_ONLY_A",
    language: "en",
  });

  // Unauthorized request rejected
  const loaded = await loadRoom(roomA.id);
  assert.throws(() => requireAuthRole(loaded, "invalid-token-value"));
  const unauthRes = await roomGet(
    new Request(`https://example.org/api/rooms/${roomA.id}`, {
      headers: { "sec-fetch-site": "same-origin", host: "example.org" },
    }),
    { params: Promise.resolve({ id: roomA.id }) },
  );
  assert.equal(unauthRes.status, 401);

  // B views room BEFORE locking: A's text MUST NOT leak!
  const bViewBefore = serializeRoomForRole(loaded, "b");
  assert.equal(bViewBefore.otherLocked, true);
  assert.equal(bViewBefore.submissions.a, null);
  assert.equal(JSON.stringify(bViewBefore).includes("PRIVATE_A_50000"), false);

  // Re-submitting after lock must fail
  await assert.rejects(
    () =>
      submitToLiveRoom(roomA.id, tokenA, {
        text: "Rewritten offer",
        language: "en",
      }),
    /already locked/,
  );

  // Preview exposes zero text
  const previewRes = await roomGet(
    new Request(`https://example.org/api/rooms/${roomA.id}?preview=1`, {
      headers: { "sec-fetch-site": "same-origin", host: "example.org" },
    }),
    { params: Promise.resolve({ id: roomA.id }) },
  );
  const previewJson = await previewRes.text();
  assert.equal(previewRes.status, 200);
  assert.equal(previewJson.includes("PRIVATE_A_50000"), false);

  // B locks -> now BOTH can see submissions
  const afterB = await submitToLiveRoom(roomA.id, tokenB, {
    text: "PRIVATE_B_60000",
    language: "en",
  });
  assert.equal(afterB.submissions.a?.text, "PRIVATE_A_50000_ONLY_A");
  assert.equal(afterB.submissions.b?.text, "PRIVATE_B_60000");

  // Confirm with wrong version fails 409 after edit
  const loaded2 = await loadRoom(roomA.id);
  loaded2.phase = "reviewing";
  loaded2.rows = [
    {
      topic: "Price",
      category: "pricing",
      a: "INR 50000",
      b: "INR 60000",
      sourceExcerptA: "",
      sourceExcerptB: "",
      status: "conflicting",
      confidence: 0.99,
      explanation: "Differs by 10000",
      question: "What price?",
      decisionSource: "deterministic",
      matchedBy: ["money:diff"],
      value: "INR 55000",
    },
  ];
  loaded2.comparison = {
    terms: [],
    flags: [],
    meta: {
      auditStatus: "ok",
      prismStatus: "ok",
      latencyMs: 10,
      pipeline: "pakka-v2",
    },
  };
  const { saveRoom } = await import("../lib/rooms");
  await saveRoom(loaded2);

  // A confirms v1
  const confA = await roomAction(
    new Request(`https://example.org/api/rooms/${roomA.id}/confirm`, {
      method: "POST",
      headers: {
        origin: "https://example.org",
        host: "example.org",
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ agreed: true, version: 1 }),
    }),
    { params: Promise.resolve({ id: roomA.id, action: "confirm" }) },
  );
  assert.equal(confA.status, 200);
  assert.ok((await confA.json()).confirmations.a);

  // B edits term -> bumps to v2 and clears A's confirmation!
  const editB = await roomAction(
    new Request(`https://example.org/api/rooms/${roomA.id}/update`, {
      method: "POST",
      headers: {
        origin: "https://example.org",
        host: "example.org",
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ index: 0, value: "INR 54000", expectedVersion: 1 }),
    }),
    { params: Promise.resolve({ id: roomA.id, action: "update" }) },
  );
  const editedJson = await editB.json();
  assert.equal(editedJson.version, 2);
  assert.equal(editedJson.confirmations.a, null);
  assert.equal(editedJson.confirmations.b, null);

  // Confirming stale v1 must return 409!
  const staleConf = await roomAction(
    new Request(`https://example.org/api/rooms/${roomA.id}/confirm`, {
      method: "POST",
      headers: {
        origin: "https://example.org",
        host: "example.org",
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ agreed: true, version: 1 }),
    }),
    { params: Promise.resolve({ id: roomA.id, action: "confirm" }) },
  );
  assert.equal(staleConf.status, 409);

  // Deterministic receipt ID format
  const rid = await computeReceiptId(
    2,
    [{ topic: "Price", value: "INR 54000" }],
    "blind-room-live",
    "2026-12-26T10:00:00Z",
  );
  assert.match(rid, /^PAKKA-[A-F0-9]{10}$/);
});

test("KV_REST_API_URL and KV_REST_API_TOKEN enable Upstash Redis room mode on Vercel", async (t) => {
  const { persistentRoomMode, roomStoreDelete, roomStoreGet, roomStoreSet } =
    await import("../lib/room-store");
  const prev = {
    vercel: process.env.VERCEL,
    url: process.env.KV_REST_API_URL,
    token: process.env.KV_REST_API_TOKEN,
    upUrl: process.env.UPSTASH_REDIS_REST_URL,
    upToken: process.env.UPSTASH_REDIS_REST_TOKEN,
  };
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.VERCEL = "1";
  process.env.KV_REST_API_URL = "https://example-upstash.kv.vercel-storage.com/";
  process.env.KV_REST_API_TOKEN = "test-kv-token";

  const calls: { url: string; auth: string | null; body: unknown }[] = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const body = JSON.parse(String(init?.body ?? "null"));
    calls.push({ url: String(url), auth: headers.get("authorization"), body });
    if (body[0] === "GET") {
      return new Response(JSON.stringify({ result: '{"ok":true}' }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ result: "OK" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;

  t.after(() => {
    globalThis.fetch = origFetch;
    if (prev.vercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = prev.vercel;
    if (prev.url === undefined) delete process.env.KV_REST_API_URL;
    else process.env.KV_REST_API_URL = prev.url;
    if (prev.token === undefined) delete process.env.KV_REST_API_TOKEN;
    else process.env.KV_REST_API_TOKEN = prev.token;
    if (prev.upUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
    else process.env.UPSTASH_REDIS_REST_URL = prev.upUrl;
    if (prev.upToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
    else process.env.UPSTASH_REDIS_REST_TOKEN = prev.upToken;
  });

  assert.equal(persistentRoomMode(), "redis");
  await roomStoreSet("ABCD1234", '{"ok":true}');
  assert.equal(await roomStoreGet("ABCD1234"), '{"ok":true}');
  await roomStoreDelete("ABCD1234");

  assert.equal(calls.length, 3);
  assert.equal(calls[0].url, "https://example-upstash.kv.vercel-storage.com");
  assert.equal(calls[0].auth, "Bearer test-kv-token");
  assert.deepEqual(calls[0].body, [
    "SET",
    "pakka:room:ABCD1234",
    '{"ok":true}',
    "EX",
    86400,
  ]);
  assert.deepEqual(calls[1].body, ["GET", "pakka:room:ABCD1234"]);
  assert.deepEqual(calls[2].body, [
    "DEL",
    "pakka:room:ABCD1234",
    "pakka:lock:ABCD1234",
    "pakka:cmp:ABCD1234",
  ]);
});
