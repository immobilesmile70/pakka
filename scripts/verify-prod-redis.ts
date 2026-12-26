import assert from "node:assert/strict";
import { computeReceiptId } from "../lib/receipt";

const BASE = (process.argv[2] || "https://pakka-psi.vercel.app").replace(
  /\/+$/,
  "",
);
const ORIGIN = new URL(BASE).origin;

async function req(
  path: string,
  opts: {
    method?: string;
    token?: string;
    body?: unknown;
    sameOrigin?: boolean;
  } = {},
) {
  const headers: Record<string, string> = {};
  if (opts.sameOrigin !== false) {
    headers.Origin = ORIGIN;
    headers["Sec-Fetch-Site"] = "same-origin";
  }
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch(BASE + path, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: "no-store",
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // non-json
  }
  return { status: res.status, text, json };
}

async function cleanup(id: string, token: string) {
  try {
    await req(`/api/rooms/${id}`, { method: "DELETE", token });
  } catch {
    // best-effort cleanup
  }
}

async function main() {
  const report: Record<string, unknown> = { base: BASE, date: new Date().toISOString() };

  // 1. Check Redis mode
  const mode = await req("/api/rooms");
  assert.equal(mode.status, 200, `GET /api/rooms returned ${mode.status}: ${mode.text}`);
  assert.equal(mode.json.storage, "redis", `Expected redis, got ${JSON.stringify(mode.json)}`);
  assert.equal(mode.json.supportsLiveSync, true);
  report.roomMode = mode.json;
  console.log("1. Redis room mode verified:", mode.json);

  // 2. Room 1: A locks first, B locks second, full CAS & concurrency matrix
  const c1 = await req("/api/rooms", { body: { label: "Synthetic Redis QA 1" } });
  assert.equal(c1.status, 200);
  const id1 = (c1.json.room as { id: string }).id;
  const tokA1 = c1.json.token as string;
  try {
    // Preview leaks nothing & unauth returns 401/403
    const unauth = await req(`/api/rooms/${id1}`);
    assert.equal(unauth.status, 401);
    const badTok = await req(`/api/rooms/${id1}`, { token: "invalid-token-1234567890" });
    assert.equal(badTok.status, 403);
    const crossSite = await req(`/api/rooms/${id1}`, { token: tokA1, sameOrigin: false });
    assert.equal(crossSite.status, 403);

    // Join seat B & verify second join blocked (409)
    const j1 = await req(`/api/rooms/${id1}/join`, { body: {} });
    assert.equal(j1.status, 200);
    const tokB1 = j1.json.token as string;
    const jDup = await req(`/api/rooms/${id1}/join`, { body: {} });
    assert.equal(jDup.status, 409);

    // A locks first -> blind isolation verified!
    const sA1 = await req(`/api/rooms/${id1}/submit`, {
      token: tokA1,
      body: { text: "SECRET_REDIS_A1: 20 chairs for ₹5,000 plus 18% GST.", language: "en" },
    });
    assert.equal(sA1.status, 200);
    const preview1 = await req(`/api/rooms/${id1}?preview=1`);
    assert.equal(preview1.status, 200);
    assert.ok(!preview1.text.includes("SECRET_REDIS_A1"));
    const bEarly = await req(`/api/rooms/${id1}`, { token: tokB1 });
    assert.equal(bEarly.status, 200);
    assert.ok(!bEarly.text.includes("SECRET_REDIS_A1"));
    assert.equal((bEarly.json.submissions as { a: unknown }).a, null);
    const guideEarly = await req("/api/mediation/guide", {
      token: tokB1,
      body: {
        stage: "resolve",
        room: id1,
        text: "Read all terms",
        index: 0,
        language: "en",
        version: 1,
      },
    });
    assert.equal(guideEarly.status, 409);
    assert.ok(!guideEarly.text.includes("SECRET_REDIS_A1"));

    // B tries compare before locking -> 409
    const earlyCmp = await req(`/api/rooms/${id1}/compare`, { token: tokB1, body: {} });
    assert.equal(earlyCmp.status, 409);

    // B locks second
    const sB1 = await req(`/api/rooms/${id1}/submit`, {
      token: tokB1,
      body: { text: "20 chairs for ₹5,000 all-inclusive of GST.", language: "en" },
    });
    assert.equal(sB1.status, 200);
    assert.ok(sB1.text.includes("SECRET_REDIS_A1"));
    console.log("2. Order A->B lock, blind isolation, and auth gates verified.");

    // Simultaneous compare calls by both A and B (exercises CAS race handling!)
    const [cmpA, cmpB] = await Promise.all([
      req(`/api/rooms/${id1}/compare`, { token: tokA1, body: {} }),
      req(`/api/rooms/${id1}/compare`, { token: tokB1, body: {} }),
    ]);
    assert.equal(cmpA.status, 200, `cmpA failed: ${cmpA.status} ${cmpA.text}`);
    assert.equal(cmpB.status, 200, `cmpB failed: ${cmpB.status} ${cmpB.text}`);
    const rowsA = cmpA.json.rows as { topic: string; value: string; status: string }[];
    const rowsB = cmpB.json.rows as { topic: string; value: string; status: string }[];
    assert.equal(rowsA.length, rowsB.length);
    console.log("3. Simultaneous compare CAS handling verified.");

    // Acknowledge audit flags if present so we can test confirmation flow
    let ver = cmpA.json.version as number;
    const flags = ((cmpA.json.comparison as { flags?: unknown[] })?.flags ?? []).length;
    if (flags > 0) {
      const rev = await req(`/api/rooms/${id1}/review-notes`, {
        token: tokA1,
        body: { reviewed: true, expectedVersion: ver },
      });
      assert.equal(rev.status, 200);
    }

    // Open terms: test proposal, spoofed role rejected, concurrent approvals, conflicting edits, stale 409
    const openIndices = rowsA
      .map((r, i) => ({ r, i }))
      .filter(({ r }) => !r.value.trim())
      .map(({ i }) => i);
    assert.ok(openIndices.length >= 1, "Expected at least one open conflict");
    const targetIdx = openIndices[0];

    // Simultaneous conflicting proposals on the SAME version -> exactly 1 wins (200), 1 rejected (409)!
    const [updA, updB] = await Promise.all([
      req(`/api/rooms/${id1}/update`, {
        token: tokA1,
        body: { index: targetIdx, value: "₹5,000 + 18% GST", expectedVersion: ver },
      }),
      req(`/api/rooms/${id1}/update`, {
        token: tokB1,
        body: { index: targetIdx, value: "₹5,000 inclusive of GST", expectedVersion: ver },
      }),
    ]);
    const statuses = [updA.status, updB.status].sort();
    assert.deepEqual(statuses, [200, 409], `Expected [200,409], got ${statuses}`);
    const winner = updA.status === 200 ? updA : updB;
    ver = winner.json.version as number;
    console.log("4. Simultaneous conflicting edits -> exact [200, 409] CAS verified.");

    // Role spoofing rejected (.strict() schema rejects extra `role` field)
    const spoof = await req(`/api/rooms/${id1}/approve`, {
      token: tokA1,
      body: { role: "b", expectedVersion: ver },
    });
    assert.equal(spoof.status, 400);

    // Concurrent approvals -> BOTH succeed (200) and apply term once!
    const [appA, appB] = await Promise.all([
      req(`/api/rooms/${id1}/approve`, { token: tokA1, body: { expectedVersion: ver } }),
      req(`/api/rooms/${id1}/approve`, { token: tokB1, body: { expectedVersion: ver } }),
    ]);
    assert.equal(appA.status, 200);
    assert.equal(appB.status, 200);
    const afterApp = await req(`/api/rooms/${id1}`, { token: tokA1 });
    assert.equal(afterApp.status, 200);
    assert.equal(afterApp.json.proposal, null);
    ver = afterApp.json.version as number;
    console.log("5. Concurrent mutual approvals verified.");

    // Resolve any remaining open terms sequentially with explicit mutual approvals
    const currentRows = afterApp.json.rows as { value: string; a: string; b: string }[];
    for (let i = 0; i < currentRows.length; i++) {
      if (currentRows[i].value.trim()) continue;
      const val = currentRows[i].a || currentRows[i].b || "Agreed standard wording";
      const p = await req(`/api/rooms/${id1}/update`, {
        token: tokA1,
        body: { index: i, value: val, expectedVersion: ver },
      });
      assert.equal(p.status, 200);
      ver = p.json.version as number;
      const a1 = await req(`/api/rooms/${id1}/approve`, {
        token: tokA1,
        body: { expectedVersion: ver },
      });
      assert.equal(a1.status, 200);
      assert.equal(a1.json.outcome, "await_other");
      const a2 = await req(`/api/rooms/${id1}/approve`, {
        token: tokB1,
        body: { expectedVersion: ver },
      });
      assert.equal(a2.status, 200);
      assert.equal(a2.json.outcome, "apply");
      ver = a2.json.version as number;
    }

    // Stale confirm rejected (409)
    const staleConfirm = await req(`/api/rooms/${id1}/confirm`, {
      token: tokA1,
      body: { agreed: true, version: Math.max(1, ver - 1) },
    });
    assert.equal(staleConfirm.status, 409);

    // A confirms, then B edits a term -> BOTH confirmations must clear!
    const confAFirst = await req(`/api/rooms/${id1}/confirm`, {
      token: tokA1,
      body: { agreed: true, version: ver },
    });
    assert.equal(confAFirst.status, 200);
    assert.ok((confAFirst.json.confirmations as { a: string | null }).a);

    const editAfterConf = await req(`/api/rooms/${id1}/update`, {
      token: tokB1,
      body: { index: targetIdx, value: "₹5,500 inclusive of GST", expectedVersion: ver },
    });
    assert.equal(editAfterConf.status, 200);
    ver = editAfterConf.json.version as number;
    assert.equal((editAfterConf.json.confirmations as { a: string | null }).a, null);
    assert.equal((editAfterConf.json.confirmations as { b: string | null }).b, null);
    console.log("6. Edit after confirmation cleared both confirmations.");

    // Approve revised wording & confirm concurrently from both devices
    await Promise.all([
      req(`/api/rooms/${id1}/approve`, { token: tokA1, body: { expectedVersion: ver } }),
      req(`/api/rooms/${id1}/approve`, { token: tokB1, body: { expectedVersion: ver } }),
    ]);
    const finalState = await req(`/api/rooms/${id1}`, { token: tokA1 });
    ver = finalState.json.version as number;
    const [cfA, cfB] = await Promise.all([
      req(`/api/rooms/${id1}/confirm`, { token: tokA1, body: { agreed: true, version: ver } }),
      req(`/api/rooms/${id1}/confirm`, { token: tokB1, body: { agreed: true, version: ver } }),
    ]);
    assert.equal(cfA.status, 200);
    assert.equal(cfB.status, 200);

    // Reload recovery + matching receipt IDs across devices
    const [reloadA, reloadB] = await Promise.all([
      req(`/api/rooms/${id1}`, { token: tokA1 }),
      req(`/api/rooms/${id1}`, { token: tokB1 }),
    ]);
    assert.equal(reloadA.json.phase, "confirmed");
    assert.equal(reloadB.json.phase, "confirmed");
    const tsA = [
      (reloadA.json.confirmations as { a: string; b: string }).a,
      (reloadA.json.confirmations as { a: string; b: string }).b,
    ].sort().at(-1)!;
    const tsB = [
      (reloadB.json.confirmations as { a: string; b: string }).a,
      (reloadB.json.confirmations as { a: string; b: string }).b,
    ].sort().at(-1)!;
    const ridA = await computeReceiptId(
      reloadA.json.version as number,
      reloadA.json.rows as { topic: string; value: string }[],
      "blind-room-live",
      tsA,
    );
    const ridB = await computeReceiptId(
      reloadB.json.version as number,
      reloadB.json.rows as { topic: string; value: string }[],
      "blind-room-live",
      tsB,
    );
    assert.equal(ridA, ridB);
    assert.match(ridA, /^PAKKA-[A-F0-9]{10}$/);
    console.log("7. Reload recovery and matching receipt ID verified:", ridA);
  } finally {
    await cleanup(id1, tokA1);
  }

  // 3. Room 2: B locks first, A locks second
  const c2 = await req("/api/rooms", { body: { label: "Synthetic Redis QA 2" } });
  const id2 = (c2.json.room as { id: string }).id;
  const tokA2 = c2.json.token as string;
  try {
    const j2 = await req(`/api/rooms/${id2}/join`, { body: {} });
    const tokB2 = j2.json.token as string;
    const sB2 = await req(`/api/rooms/${id2}/submit`, {
      token: tokB2,
      body: { text: "SECRET_REDIS_B2: 10 desks for ₹9,000.", language: "en" },
    });
    assert.equal(sB2.status, 200);
    const aEarly = await req(`/api/rooms/${id2}`, { token: tokA2 });
    assert.ok(!aEarly.text.includes("SECRET_REDIS_B2"));
    const sA2 = await req(`/api/rooms/${id2}/submit`, {
      token: tokA2,
      body: { text: "10 desks for ₹10,000.", language: "en" },
    });
    assert.equal(sA2.status, 200);
    assert.ok(sA2.text.includes("SECRET_REDIS_B2"));
    console.log("8. Reverse lock order (B->A) blind isolation verified.");
  } finally {
    await cleanup(id2, tokA2);
  }

  // 4. Room 3: Simultaneous account submissions!
  const c3 = await req("/api/rooms", { body: { label: "Synthetic Redis QA 3" } });
  const id3 = (c3.json.room as { id: string }).id;
  const tokA3 = c3.json.token as string;
  try {
    const j3 = await req(`/api/rooms/${id3}/join`, { body: {} });
    const tokB3 = j3.json.token as string;
    const [subA, subB] = await Promise.all([
      req(`/api/rooms/${id3}/submit`, {
        token: tokA3,
        body: { text: "Rent ₹20,000, deposit ₹40,000.", language: "en" },
      }),
      req(`/api/rooms/${id3}/submit`, {
        token: tokB3,
        body: { text: "Rent ₹20,000, deposit ₹60,000.", language: "en" },
      }),
    ]);
    assert.equal(subA.status, 200);
    assert.equal(subB.status, 200);
    const both = await req(`/api/rooms/${id3}`, { token: tokA3 });
    assert.equal(both.json.phase, "ready_to_compare");
    console.log("9. Simultaneous account submissions CAS retry verified.");
  } finally {
    await cleanup(id3, tokA3);
  }

  // 5. Missing/deleted room returns 404 (matches expiration behavior)
  const gone = await req(`/api/rooms/${id3}`, { token: tokA3 });
  assert.equal(gone.status, 404);
  console.log("10. Deleted/missing room returns 404 cleanly.");
  console.log("ALL PRODUCTION REDIS SYNCHRONIZATION CHECKS PASSED!");
}

main().catch((e) => {
  console.error("PROD REDIS VERIFY FAILED:", e);
  process.exitCode = 1;
});
