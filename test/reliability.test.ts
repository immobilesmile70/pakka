import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DEMO_SCENARIOS } from "../lib/demo-scenarios";
import { nextIssue } from "../lib/resolution";
import {
  createLiveRoom,
  initialRowsFromComparison,
  isRoomExpired,
  joinLiveRoom,
  loadRoom,
  saveRoom,
  submitToLiveRoom,
} from "../lib/rooms";
import {
  acquireCompareLock,
  cleanupStaleRooms,
  releaseCompareLock,
  roomStoreGet,
  withRoomLock,
} from "../lib/room-store";
import {
  checkRateLimit,
  extractDeviceFingerprint,
  rateLimitHeaders,
} from "../lib/rate-limit";
import { POST as route } from "../app/api/rooms/[id]/[action]/route";

const comparison = DEMO_SCENARIOS[0].snapshot!;
const baseRows = initialRowsFromComparison(comparison);
const openIdx = nextIssue(baseRows)!;

function withTempStore(t: test.TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "pakka-rel-"));
  const storePath = join(dir, "rooms.json");
  const prev = process.env.PAKKA_ROOM_STORE_PATH;
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  const prevKvUrl = process.env.KV_REST_API_URL;
  const prevKvTok = process.env.KV_REST_API_TOKEN;
  delete process.env.UPSTASH_REDIS_REST_URL;
  delete process.env.UPSTASH_REDIS_REST_TOKEN;
  delete process.env.KV_REST_API_URL;
  delete process.env.KV_REST_API_TOKEN;
  process.env.PAKKA_ROOM_STORE_PATH = storePath;
  t.after(() => {
    if (prev !== undefined) process.env.PAKKA_ROOM_STORE_PATH = prev;
    else delete process.env.PAKKA_ROOM_STORE_PATH;
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    if (prevTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    if (prevKvUrl !== undefined) process.env.KV_REST_API_URL = prevKvUrl;
    if (prevKvTok !== undefined) process.env.KV_REST_API_TOKEN = prevKvTok;
    rmSync(dir, { recursive: true, force: true });
  });
  return { dir, storePath };
}

test("simultaneous conflicting mediator proposals resolve deterministically with conflict details, and identical proposals auto-converge", async (t) => {
  withTempStore(t);
  const {
    room: { id },
    token: tokA,
  } = await createLiveRoom("Conflict Resolver Test");
  const { token: tokB } = await joinLiveRoom(id);
  await submitToLiveRoom(id, tokA, { text: "A: 50000 + GST", language: "en" });
  await submitToLiveRoom(id, tokB, { text: "B: 50000 incl GST", language: "en" });
  const seeded = await loadRoom(id);
  seeded.comparison = comparison;
  seeded.rows = baseRows.map((r) => ({ ...r }));
  seeded.phase = "reviewing";
  await saveRoom(seeded);

  const call = (action: string, token: string, body: unknown, device: string) =>
    route(
      new Request(`https://example.org/api/rooms/${id}/${action}`, {
        method: "POST",
        headers: {
          origin: "https://example.org",
          host: "example.org",
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
          "X-Pakka-Device": device,
        },
        body: JSON.stringify(body),
      }),
      { params: Promise.resolve({ id, action }) },
    );

  // 1. Conflicting simultaneous proposals: one wins, loser gets 409 + conflict details + latest room.
  const [resA, resB] = await Promise.all([
    call(
      "send_proposal",
      tokA,
      {
        index: openIdx,
        value: "₹50,000 + 18% GST",
        expectedVersion: 1,
        expectedProposalId: null,
        idempotencyKey: "mut_conf_a1",
      },
      "device_alpha_001",
    ),
    call(
      "send_proposal",
      tokB,
      {
        index: openIdx,
        value: "₹54,000 all-inclusive",
        expectedVersion: 1,
        expectedProposalId: null,
        idempotencyKey: "mut_conf_b1",
      },
      "device_bravo_002",
    ),
  ]);
  assert.deepEqual([resA.status, resB.status].sort(), [200, 409]);
  const winnerJson = await (resA.status === 200 ? resA : resB).json();
  const loserJson = await (resA.status === 409 ? resA : resB).json();
  assert.equal(loserJson.code, "concurrent_proposal");
  assert.ok(loserJson.conflict);
  assert.equal(loserJson.conflict.winnerValue, winnerJson.proposal.value);
  assert.equal(loserJson.room.proposal.id, winnerJson.proposal.id);

  // 2. Sender accidental overwrite without expectedProposalId is blocked cleanly.
  const winnerTok = winnerJson.proposal.by === "a" ? tokA : tokB;
  const dupSender = await call(
    "send_proposal",
    winnerTok,
    {
      index: openIdx,
      value: "₹52,000 flat",
      expectedVersion: winnerJson.version,
      idempotencyKey: "mut_dup_sender",
    },
    "device_alpha_001",
  );
  assert.equal(dupSender.status, 409);
  assert.equal((await dupSender.json()).code, "already_pending");

  // 3. Other side simultaneously submits the EXACT SAME wording -> auto-converges into agreement!
  const otherTok = winnerJson.proposal.by === "a" ? tokB : tokA;
  const converge = await call(
    "send_proposal",
    otherTok,
    {
      index: openIdx,
      value: "  " + winnerJson.proposal.value + "  ",
      expectedVersion: 1, // even with stale version from before winner landed!
      expectedProposalId: null,
      idempotencyKey: "mut_converge_01",
    },
    "device_bravo_002",
  );
  assert.equal(converge.status, 200);
  const convergeJson = await converge.json();
  assert.equal(convergeJson.outcome, "apply");
  assert.equal(convergeJson.converged, true);
  assert.equal(convergeJson.proposal, null);
  assert.equal(convergeJson.rows[openIdx].value, winnerJson.proposal.value);
  assert.equal(convergeJson.recentConflict.resolved, "converged");
});

test("stale rooms expire cleanly, corrupt proposals self-heal, and stale file locks are reaped", async (t) => {
  const { storePath } = withTempStore(t);

  // 1. Stale file lock (>12s old) does not permanently brick room mutations.
  const staleLock = storePath + ".room.LOCKTEST.lock";
  writeFileSync(staleLock, "", "utf8");
  const past = new Date(Date.now() - 20_000);
  utimesSync(staleLock, past, past);
  const val = await withRoomLock("LOCKTEST", async () => "acquired");
  assert.equal(val, "acquired");

  // 2. Compare lock prevents simultaneous duplicate LLM runs.
  const lock1 = await acquireCompareLock("CMP12345");
  assert.ok(lock1);
  assert.equal(await acquireCompareLock("CMP12345"), null);
  await releaseCompareLock("CMP12345", lock1);
  const lock2 = await acquireCompareLock("CMP12345");
  assert.ok(lock2);
  await releaseCompareLock("CMP12345", lock2);

  // 3. Expired unjoined collecting room is deleted actively on loadRoom().
  const { room: unjoined } = await createLiveRoom("Abandoned Room");
  const rawUnjoined = await loadRoom(unjoined.id);
  rawUnjoined.lastActivityAt = new Date(Date.now() - 7 * 60 * 60 * 1000).toISOString();
  assert.equal(isRoomExpired(rawUnjoined), true);
  rawUnjoined.expiresAt = new Date(Date.now() - 1000).toISOString();
  // Write expired payload straight into store via save bypassed check? Use roomStoreSet.
  const { roomStoreSet } = await import("../lib/room-store");
  await roomStoreSet(unjoined.id, JSON.stringify(rawUnjoined));
  await assert.rejects(() => loadRoom(unjoined.id), /expired/);
  assert.equal(await roomStoreGet(unjoined.id), null);

  // 4. Room past 72h absolute lifetime cap expires even if expiresAt is future.
  const { room: ancient } = await createLiveRoom("Ancient Room");
  const loadedAncient = await loadRoom(ancient.id);
  loadedAncient.createdAt = new Date(Date.now() - 73 * 60 * 60 * 1000).toISOString();
  assert.equal(isRoomExpired(loadedAncient), true);

  // 5. Out-of-bounds corrupt proposal self-heals on loadRoom().
  const { room: corrupt } = await createLiveRoom("Corrupt Proposal Room");
  const loadedCorrupt = await loadRoom(corrupt.id);
  loadedCorrupt.proposal = {
    id: "bad",
    index: 99,
    value: "ghost",
    by: "a",
    version: 1,
    approvals: { a: true, b: false },
    createdAt: new Date().toISOString(),
  };
  await roomStoreSet(corrupt.id, JSON.stringify(loadedCorrupt));
  const healed = await loadRoom(corrupt.id);
  assert.equal(healed.proposal, null);
});

test("Redis cleanupStaleRooms deletes expired rooms and restores TTL on unexpiring keys", async (t) => {
  const prevUrl = process.env.UPSTASH_REDIS_REST_URL;
  const prevTok = process.env.UPSTASH_REDIS_REST_TOKEN;
  process.env.UPSTASH_REDIS_REST_URL = "https://mock-redis.example.com";
  process.env.UPSTASH_REDIS_REST_TOKEN = "mock-token";

  const deleted: string[][] = [];
  const expired: [string, number][] = [];
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async (_url: string | URL | Request, init?: RequestInit) => {
    const cmd = JSON.parse(String(init?.body ?? "[]")) as (string | number)[];
    const op = cmd[0];
    if (op === "SET" && cmd[1] === "pakka:cleanup:last") {
      return Response.json({ result: "OK" });
    }
    if (op === "SCAN") {
      return Response.json({
        result: ["0", ["pakka:room:OLD12345", "pakka:room:NOTTL123"]],
      });
    }
    if (op === "GET") {
      if (cmd[1] === "pakka:room:OLD12345") {
        return Response.json({
          result: JSON.stringify({
            createdAt: new Date(Date.now() - 80 * 3600 * 1000).toISOString(),
          }),
        });
      }
      return Response.json({
        result: JSON.stringify({
          createdAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 3600 * 1000).toISOString(),
          tokenHashB: "abc",
          phase: "reviewing",
        }),
      });
    }
    if (op === "TTL") {
      return Response.json({
        result: cmd[1] === "pakka:room:NOTTL123" ? -1 : 100,
      });
    }
    if (op === "DEL") {
      deleted.push(cmd.slice(1).map(String));
      return Response.json({ result: 1 });
    }
    if (op === "EXPIRE") {
      expired.push([String(cmd[1]), Number(cmd[2])]);
      return Response.json({ result: 1 });
    }
    return Response.json({ result: "OK" });
  }) as typeof fetch;

  t.after(() => {
    globalThis.fetch = origFetch;
    if (prevUrl !== undefined) process.env.UPSTASH_REDIS_REST_URL = prevUrl;
    else delete process.env.UPSTASH_REDIS_REST_URL;
    if (prevTok !== undefined) process.env.UPSTASH_REDIS_REST_TOKEN = prevTok;
    else delete process.env.UPSTASH_REDIS_REST_TOKEN;
  });

  const res = await cleanupStaleRooms();
  assert.equal(res.cleaned, 1);
  assert.deepEqual(deleted[0], [
    "pakka:room:OLD12345",
    "pakka:lock:OLD12345",
    "pakka:cmp:OLD12345",
  ]);
  assert.equal(expired.length, 1);
  assert.equal(expired[0][0], "pakka:room:NOTTL123");
  assert.ok(expired[0][1] > 0);
});

test("IP + device fingerprint rate limiting isolates devices behind shared NAT while capping abusers", async () => {
  const makeReq = (ip: string, device: string, ua = "TestBrowser/1.0") =>
    new Request("https://example.org/api/test-rl", {
      method: "POST",
      headers: {
        "x-forwarded-for": ip,
        "x-pakka-device": device,
        "user-agent": ua,
      },
    });

  const fp1 = extractDeviceFingerprint(makeReq("203.0.113.10", "dev_one_1234"));
  const fp2 = extractDeviceFingerprint(makeReq("203.0.113.10", "dev_two_5678"));
  assert.notEqual(fp1, fp2);
  assert.doesNotMatch(fp1, /203\.0\.113|TestBrowser/);

  const scope = "unit-rl-" + Date.now();
  // Device 1 exhausts device limit of 2; Device 2 on SAME IP still gets through!
  const r1 = await checkRateLimit(makeReq("203.0.113.10", "dev_one_1234"), {
    tier: "ai",
    scopeKey: scope,
    devicePerMin: 2,
    ipPerMin: 4,
  });
  const r2 = await checkRateLimit(makeReq("203.0.113.10", "dev_one_1234"), {
    tier: "ai",
    scopeKey: scope,
    devicePerMin: 2,
    ipPerMin: 4,
  });
  const r3 = await checkRateLimit(makeReq("203.0.113.10", "dev_one_1234"), {
    tier: "ai",
    scopeKey: scope,
    devicePerMin: 2,
    ipPerMin: 4,
  });
  assert.equal(r1.allowed, true);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, false);
  assert.equal(r3.scope, "device");
  const hdrs = rateLimitHeaders(r3);
  assert.ok(Number(hdrs["Retry-After"]) >= 1);
  assert.equal(hdrs["X-RateLimit-Remaining"], "0");

  // Device 2 on the exact same IP is still allowed (generous shared NAT support).
  const d2 = await checkRateLimit(makeReq("203.0.113.10", "dev_two_5678"), {
    tier: "ai",
    scopeKey: scope,
    devicePerMin: 2,
    ipPerMin: 4,
  });
  assert.equal(d2.allowed, true);

  // Third device on same IP hits IP-level cap (4 total already hit by d1(2)+d2(1)=3 -> 4th ok, 5th blocked).
  const d3a = await checkRateLimit(makeReq("203.0.113.10", "dev_three_999"), {
    tier: "ai",
    scopeKey: scope,
    devicePerMin: 2,
    ipPerMin: 4,
  });
  const d3b = await checkRateLimit(makeReq("203.0.113.10", "dev_three_999"), {
    tier: "ai",
    scopeKey: scope,
    devicePerMin: 2,
    ipPerMin: 4,
  });
  assert.equal(d3a.allowed, true);
  assert.equal(d3b.allowed, false);
  assert.equal(d3b.scope, "ip");
});
