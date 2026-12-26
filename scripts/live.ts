import { compare, audit } from "../lib/compare";
import assert from "node:assert/strict";

async function main() {
  const sources = {
    a: {
      text: "I will supply 20 chairs on Friday for INR 5000, including delivery.",
      language: "en" as const,
    },
    b: {
      text: "I want 20 chairs on Friday for INR 6000.",
      language: "en" as const,
    },
  };
  const result = await compare(sources);
  console.log(JSON.stringify(result, null, 2));
  assert(result.terms.some((t) => t.status === "aligned"));
  assert(
    result.terms.some((t) =>
      ["missing", "ambiguous", "needs_confirmation"].includes(t.status),
    ),
  );
  assert(
    result.terms.some(
      (t) =>
        t.status === "conflicting" && t.a.includes("5") && t.b.includes("6"),
    ),
  );
  const flags = await audit(sources, [
    { topic: "Price", a: "INR 40", b: "INR 6000" },
  ]);
  console.log(flags);
  assert(
    flags.some((f) => f.kind === "error") &&
      flags.some((f) => f.kind === "omission"),
  );
}
main().catch((err) => {
  console.error(
    err.name,
    err.statusCode,
    err.body?.request_id,
    err.body?.error?.message?.slice(0, 250) ||
      err.body?.message?.slice(0, 250) ||
      err.message?.slice(0, 180),
  );
  process.exitCode = 1;
});
