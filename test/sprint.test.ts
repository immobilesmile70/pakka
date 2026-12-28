import { test } from "node:test";
import assert from "node:assert/strict";
import {
  compareDeterministic,
  parseMoney,
  parseTaxMode,
  enrichFinancialImpacts,
  type FinancialImpact,
} from "../lib/analysis";
import {
  mergeDecision,
  preserveDeliveryCost,
  structured,
} from "../lib/compare";
import { calculate } from "../lib/resolution";
import { canAutoAccept } from "../lib/summary";
import { POST as guide } from "../app/api/mediation/guide/route";
import { z } from "zod";
import cases from "../eval/cases.json";
import { languageIds } from "../lib/languages";

const check = (a: string, b: string) =>
  compareDeterministic({ topic: "Terms", a, b });

test("tax and amount markers must be distinct words", () => {
  assert.equal(parseTaxMode("Install in 4 days"), "unspecified");
  assert.equal(parseTaxMode("₹5,000, no GST extra"), "inclusive");
  assert.equal(parseMoney("5 hours 30 minutes"), null);
});

test("a matching price or duration cannot erase an omitted obligation", () => {
  for (const [a, b] of [
    ["₹8,300 with 3-year warranty", "INR 8300"],
    ["₹500 including GST", "₹500"],
    ["₹120 on Friday", "₹120 on Monday"],
    ["₹2100 + 18% GST, 30% advance", "₹2100 + 18% GST, 50% advance"],
    ["₹3600 on delivery", "₹3600 on signing"],
    ["₹60 per hour", "₹60"],
    ["5 revisions for ₹3000", "3 revisions for ₹3000"],
    ["30% advance on ₹2000", "50% advance on ₹2000"],
    ["INR 800 after delivery", "₹800 before delivery"],
    ["30 days plus late fee of 5%", "30 days"],
  ])
    assert.ok(check(a, b).status && check(a, b).status !== "aligned");
  assert.equal(check("within 5 days", "within 6 days").status, "conflicting");
  assert.equal(check("14 days", "2 weeks").status, "aligned");
});

test("no guessed tax base, currency, second amount or cross-row price", () => {
  for (const [a, b] of [
    ["₹100 including 18% GST", "₹100 + GST"],
    ["₹100 + ₹500", "₹200 + ₹400"],
    ["₹100 including GST", "$100 + 18% GST"],
    ["₹100 GST inclusive", "₹200 + 18% GST"],
    ["₹100 including 18% GST", "₹100 including 12% GST"],
  ])
    assert.equal(check(a, b).financialImpact, undefined);
  assert.equal(calculate("₹1000 + ₹200 plus 18% GST"), undefined);
  assert.equal(calculate("₹50,000 + 18% GST")?.total, "₹59,000");
  const rows: {
    topic: string;
    a: string;
    b: string;
    status: "aligned" | "conflicting";
    financialImpact?: FinancialImpact;
  }[] = [
    { topic: "Design fee", a: "₹20,000", b: "₹20,000", status: "aligned" },
    {
      topic: "Implementation fee",
      a: "₹60,000",
      b: "₹60,000",
      status: "aligned",
    },
    { topic: "Advance", a: "30%", b: "50%", status: "conflicting" },
  ];
  assert.equal(enrichFinancialImpacts(rows)[2].financialImpact, undefined);
});

test("one-sided shipping clauses survive compressed extraction with verbatim evidence", () => {
  const sources = {
    a: { text: "দাম ৫০০০ টাকা এবং ডেলিভারি ফ্রি।", language: "bn" as const },
    b: { text: "Price ₹5,000.", language: "en" as const },
  };
  const recovered = preserveDeliveryCost(sources, [
    { topic: "Price", a: "₹5000", b: "₹5000" },
  ]);
  assert.equal(recovered.length, 2);
  assert.equal(recovered[1].sourceExcerptA, "ডেলিভারি ফ্রি");
  assert.equal(recovered[1].b, "");
  assert.equal(preserveDeliveryCost(sources, recovered).length, 2);
});

test("high model confidence cannot clear missing conditions or unverifiable evidence", () => {
  for (const [a, b] of [
    ["₹50", "₹50"],
    ["₹50 including GST", "₹50"],
  ]) {
    const term = {
      topic: "Price",
      a,
      b,
      sourceExcerptA: a,
      sourceExcerptB: "",
    };
    const merged = mergeDecision({
      term,
      det: compareDeterministic(term),
      prism: { choice: "aligned", confidence: 1 },
    });
    assert.equal(canAutoAccept(merged), false);
  }
});

test("guide rejects malformed replies and mismatched draft indices before inference", async () => {
  for (const text of ["", "x".repeat(2001), "send it"]) {
    const response = await guide(
      new Request("http://localhost/api/mediation/guide", {
        method: "POST",
        headers: {
          origin: "http://localhost",
          host: "localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          stage: "resolve",
          text,
          language: "en",
          index: 0,
          version: 1,
          terms: [{ topic: "Fee", a: "a", b: "b", value: "" }],
          localDraft: { index: 1, value: "₹300" },
        }),
      }),
    );
    assert.equal(response.status, text === "send it" ? 409 : 400);
  }
});

test("do not bill another chat request after an upstream refusal", async (t) => {
  const old = process.env.SARVAM_API_KEY;
  process.env.SARVAM_API_KEY = "synthetic-offline-key";
  t.after(() => {
    if (old === undefined) delete process.env.SARVAM_API_KEY;
    else process.env.SARVAM_API_KEY = old;
  });
  const call = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "unavailable" }, { status: 402 }),
  );
  await assert.rejects(
    structured("sarvam-105b", z.object({ ok: z.boolean() }), "test", {}),
  );
  assert.equal(call.mock.callCount(), 1);
});

test("labelled corpus has independent cases across six groups, both splits and every language", () => {
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length);
  assert.equal(
    new Set(cases.map((c) => JSON.stringify([c.a, c.b]))).size,
    cases.length,
  );
  for (const c of cases)
    assert.equal(c.expectedHasRisk, c.expectedStatus !== "aligned");
  for (const lang of languageIds)
    assert.ok(cases.some((c) => c.language === lang));
  for (const group of [
    "direct",
    "missing",
    "ambiguous",
    "financial",
    "aligned",
    "multilingual",
  ]) {
    const count = cases.filter((c) =>
      group === "financial"
        ? ["tax", "financial", "monetary"].includes(c.category) &&
          c.expectedHasRisk
        : group === "multilingual"
          ? c.language !== "en"
          : group === "aligned"
            ? c.expectedStatus === "aligned"
            : c.category === group,
    ).length;
    assert.ok(count >= 10, group);
  }
  assert.ok(cases.filter((c) => c.split === "heldout").length >= 20);
});
