import test from "node:test";
import assert from "node:assert/strict";
import { code, languageIds } from "../lib/languages";
import { normalize, submissions } from "../lib/compare";
import { chunks } from "../lib/speech";
import { issues, summary, type Row } from "../lib/summary";
import { jobId, ticket } from "../lib/jobs";
import { startDub, dubOptions } from "../lib/dub";
import { startDocument } from "../lib/documents";
import { endpoint, publicError } from "../lib/api";
import { GET as mediator } from "../app/api/voice/[...path]/route";
import { POST as recording } from "../app/api/recording/route";
import { signedSession, spokenDrafts } from "../lib/mediator";

test("language matrix and endpoint-specific Odia", () => {
  assert.equal(languageIds.length, 11);
  for (const id of languageIds) {
    for (const product of ["speech", "document", "translate", "speak"] as const)
      assert.equal(code(id, product), (id === "or" ? "od" : id) + "-IN");
    for (const product of ["dub", "dictate"] as const)
      assert.equal(code(id, product), id + "-IN");
  }
});
test("bounded submissions and known languages only", () => {
  const a = { text: "買 5 chairs", language: "en" };
  assert(submissions.safeParse({ a, b: a }).success);
  for (const b of [
    { ...a, text: "  " },
    { ...a, text: "x".repeat(12001) },
    { ...a, language: "unknown" },
    null,
  ])
    assert(!submissions.safeParse({ a, b }).success);
});
test("Mayura chunks stay within limit and retain wording", () => {
  const text = "Delivery is included.\n".repeat(90) + "x".repeat(1550);
  const parts = chunks(text);
  assert(parts.every((x) => x.length <= 1000));
  assert.equal(parts.join("").replace(/\s/g, ""), text.replace(/\s/g, ""));
});
test("mediator receives unresolved terms only, summary contains accepted edits", () => {
  const row: Row = {
    status: "conflicting",
    category: "pricing",
    topic: "Price",
    a: "100",
    b: "500",
    sourceExcerptA: "100",
    sourceExcerptB: "500",
    confidence: 0.93,
    explanation: "Amounts differ by 400.",
    question: "What price?",
    decisionSource: "deterministic",
    matchedBy: ["money:diff"],
    value: "",
  };
  const rows = [row, { ...row, topic: "Already resolved", value: "200" }];
  assert.match(issues(rows), /What price/);
  assert.doesNotMatch(issues(rows), /Already resolved/);
  row.value = "400";
  assert.equal(issues(rows), "");
  assert.match(summary(rows), /400/);
  assert.doesNotMatch(summary(rows), /100|500/);
});
test("document and dub tickets are scoped, signed and expire", (t) => {
  const prior = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "temporary-test-key";
  t.after(() => {
    if (prior) process.env.SARVAM_API_KEY = prior;
    else delete process.env.SARVAM_API_KEY;
  });
  const token = ticket("document", "job_123");
  assert.equal(jobId("document", token), "job_123");
  assert.throws(() => jobId("dub", token));
  assert.throws(() => jobId("document", token.replace("123", "124")));
  assert.throws(() => jobId("document", token + "x"));
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 3601000);
  assert.throws(() => jobId("document", token));
});
test("no media or upload credential is sent without permission", async () => {
  await assert.rejects(startDub(new FormData()), /Permission/);
  const request = new Request("https://example.org/api/recording", {
    method: "POST",
    headers: { origin: "https://example.org", host: "example.org" },
    body: new FormData(),
  });
  assert.equal((await recording(request)).status, 403);
});
test("preset voice only, no implicit multi-speaker cloning", () => {
  const opts = dubOptions("en", "or");
  assert.deepEqual(opts.target_langs, ["or-IN"]);
  assert.equal(opts.voice_cloning, false);
  assert.equal(opts.num_speakers, 1);
  assert(opts.voice_id);
  assert.throws(() => dubOptions("en", "en"));
});
test("rejects invalid document signatures before creating jobs", async () => {
  await assert.rejects(
    startDocument(
      new File(["bad"], "bad.pdf", { type: "application/pdf" }),
      "en",
    ),
    /PDF/,
  );
});
test("rejects cross-site submissions and untrusted voice paths", async () => {
  const handler = endpoint(async () => {
    throw Error("should not reach");
  });
  const request = new Request("https://example.org/api/compare", {
    method: "POST",
    headers: { origin: "https://unrelated.org", host: "example.org" },
  });
  assert.equal((await handler(request)).status, 403);
  const wrong = new Request("https://example.org/api/voice/anything", {
    headers: { "sec-fetch-site": "same-origin", "x-pakka-voice": "call" },
  });
  assert.equal((await mediator(wrong)).status, 403);
  assert(!publicError(Error("sensitive text")).message.includes("sensitive"));
});
test("absent agent configuration fails closed", async (t) => {
  const prior = process.env.SARVAM_APP_ID;
  delete process.env.SARVAM_APP_ID;
  t.after(() => {
    if (prior) process.env.SARVAM_APP_ID = prior;
  });
  await assert.rejects(signedSession(), /not been configured/);
});
test("blank rows cannot discard evidence or collapse different commitments", () => {
  const price = { topic: "Deposit", a: "100", b: "" };
  const fee = { ...price, topic: "Service fee" };
  const blank = { topic: "", a: " ", b: "" };
  assert.deepEqual(
    normalize([blank, price, fee, { ...price, topic: "deposit " }]),
    [price, fee],
  );
  assert.throws(() => normalize([blank]));
  assert.throws(() => normalize([{ ...price, topic: "" }]));
});

test("spoken drafts require an open issue, a single value and verbatim wording", () => {
  const speech="We both agreed on five hundred rupees with delivery on Friday.";
  const price={id:2,value:"five hundred rupees"};
  const day={id:3,value:"Friday"};
  const open=[{id:2},{id:3}];
  assert.deepEqual(spokenDrafts(speech,open,[price,day]),[price,day]);
  assert.deepEqual(spokenDrafts(speech,open,[price,{id:2,value:"five"},{id:4,value:"Friday"}, {id:3,value:"Saturday"}]),[]);
  assert.deepEqual(spokenDrafts(speech,open,[{id:2,value:"500 rupees"}]),[]);
  assert.deepEqual(spokenDrafts("We both agree",open,[price]),[]);
});
