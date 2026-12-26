import { writeFileSync } from "node:fs";
import { compare } from "../lib/compare";
import { DEMO_SCENARIOS } from "../lib/demo-scenarios";

async function main() {
  const capturedAt = new Date().toISOString();
  const updated = [];
  for (const s of DEMO_SCENARIOS) {
    console.log(`Capturing live snapshot for scenario: ${s.id}...`);
    const snapshot = await compare({ a: s.a, b: s.b });
    console.log(
      `  -> ${snapshot.terms.length} terms, ${snapshot.flags.length} audit flags, ${snapshot.meta.latencyMs}ms (audit=${snapshot.meta.auditStatus}, prism=${snapshot.meta.prismStatus})`,
    );
    updated.push({
      ...s,
      snapshotCapturedAt: capturedAt,
      snapshot,
    });
  }
  const source = `import type { Comparison } from "./compare";
import type { Language } from "./languages";

export type DemoScenarioId = "freelancer" | "contractor" | "rental";

export type DemoScenario = {
  id: DemoScenarioId;
  title: string;
  tag: string;
  summary: string;
  a: { text: string; language: Language };
  b: { text: string; language: Language };
  snapshotCapturedAt?: string;
  snapshot?: Comparison;
};

export const DEMO_SCENARIOS: DemoScenario[] = ${JSON.stringify(updated, null, 2)};
`;
  writeFileSync("lib/demo-scenarios.ts", source, "utf8");
  console.log("Updated lib/demo-scenarios.ts with genuine live snapshots.");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
