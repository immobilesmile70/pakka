import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { compareDeterministic } from "../lib/analysis";
import { compare, compareBaseline105b, type TermStatus } from "../lib/compare";
import type { Language } from "../lib/languages";

type EvalCase = {
  id: string;
  split: "dev" | "heldout";
  category: string;
  language: Language;
  a: string;
  b: string;
  expectedStatus: TermStatus;
  expectedHasRisk: boolean;
  expectedDiff?: number;
  labelNote: string;
};

const RISK_PRIORITY: Record<TermStatus, number> = {
  conflicting: 4,
  missing: 3,
  ambiguous: 2,
  needs_confirmation: 1,
  aligned: 0,
};

function aggregateStatus(statuses: TermStatus[]): TermStatus {
  if (!statuses.length) return "needs_confirmation";
  return [...statuses].sort((x, y) => RISK_PRIORITY[y] - RISK_PRIORITY[x])[0];
}

type Prediction = {
  id: string;
  split: "dev" | "heldout";
  category: string;
  language: string;
  expectedStatus: TermStatus;
  expectedHasRisk: boolean;
  predictedStatus: TermStatus;
  predictedHasRisk: boolean;
  latencyMs: number;
  error?: string;
  auditStatus?: string;
  prismStatus?: string;
};

function computeMetrics(preds: Prediction[]) {
  const valid = preds.filter((p) => !p.error);
  let tp = 0,
    fp = 0,
    tn = 0,
    fn = 0,
    exact = 0;
  for (const p of valid) {
    if (p.expectedHasRisk && p.predictedHasRisk) tp++;
    else if (!p.expectedHasRisk && p.predictedHasRisk) fp++;
    else if (!p.expectedHasRisk && !p.predictedHasRisk) tn++;
    else fn++;
    if (p.predictedStatus === p.expectedStatus) exact++;
  }
  const precision = tp + fp > 0 ? tp / (tp + fp) : null;
  const recall = tp + fn > 0 ? tp / (tp + fn) : null;
  const f1 =
    precision !== null && recall !== null && precision + recall > 0
      ? (2 * precision * recall) / (precision + recall)
      : null;
  const exactAcc = valid.length ? exact / valid.length : 0;
  const latencies = valid.map((p) => p.latencyMs).sort((a, b) => a - b);
  const meanLatencyMs = latencies.length
    ? Number((latencies.reduce((a, b) => a + b, 0) / latencies.length).toFixed(2))
    : 0;
  const p50LatencyMs = latencies.length
    ? latencies[Math.floor(latencies.length * 0.5)]
    : 0;
  const p95LatencyMs = latencies.length
    ? latencies[Math.ceil(latencies.length * 0.95) - 1]
    : 0;

  return {
    total: preds.length,
    evaluated: valid.length,
    errors: preds.length - valid.length,
    tp,
    fp,
    tn,
    fn,
    precision: precision === null ? null : Number(precision.toFixed(4)),
    recall: recall === null ? null : Number(recall.toFixed(4)),
    f1: f1 === null ? null : Number(f1.toFixed(4)),
    exactStatusAccuracy: Number(exactAcc.toFixed(4)),
    meanLatencyMs,
    p50LatencyMs,
    p95LatencyMs,
  };
}

function groupMetrics(preds: Prediction[], key: "category" | "language" | "split") {
  const groups = new Map<string, Prediction[]>();
  for (const p of preds) {
    const k = p[key];
    groups.set(k, [...(groups.get(k) ?? []), p]);
  }
  return Object.fromEntries(
    Array.from(groups.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, list]) => [k, computeMetrics(list)]),
  );
}

async function runPool<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let idx = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      const i = idx++;
      out[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return out;
}

function argValue(flag: string): string | undefined {
  const i = process.argv.indexOf(flag);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function withRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (e) {
      const status = (e as { statusCode?: number })?.statusCode;
      if (status === 429 && attempt < retries) {
        const waitMs = 15000 * (attempt + 1);
        console.warn(`  Rate limited (429), backing off ${waitMs / 1000}s...`);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      throw e;
    }
  }
  throw new Error("Unreachable");
}

async function main() {
  const offline = process.argv.includes("--offline");
  const skipBaseline = process.argv.includes("--no-baseline");
  const baselineOnly = process.argv.includes("--baseline-only");
  const splitArg = (argValue("--split") || "all") as "dev" | "heldout" | "all";
  const limitArg = Number(argValue("--limit") || 0);
  const concurrency = Math.max(1, Math.min(4, Number(argValue("--concurrency") || 2)));

  const allCases = JSON.parse(readFileSync("eval/cases.json", "utf8")) as EvalCase[];
  let cases =
    splitArg === "all" ? allCases : allCases.filter((c) => c.split === splitArg);
  const ids = argValue("--ids")?.split(",");
  if (ids) cases = cases.filter((c) => ids.includes(c.id));
  if (!cases.length || (ids && ids.length !== cases.length)) throw new Error("Check case IDs and split.");
  if (limitArg > 0) cases = cases.slice(0, limitArg);

  console.log(
    `Evaluating ${cases.length} cases (split=${splitArg}, mode=${offline ? "offline-deterministic" : "live"}, concurrency=${concurrency})`,
  );

  mkdirSync("docs", { recursive: true });

  if (offline) {
    const preds: Prediction[] = cases.map((c) => {
      const t0 = performance.now();
      const det = compareDeterministic({ topic: c.category, a: c.a, b: c.b });
      const status = det.status ?? "needs_confirmation";
      return {
        id: c.id,
        split: c.split,
        category: c.category,
        language: c.language,
        expectedStatus: c.expectedStatus,
        expectedHasRisk: c.expectedHasRisk,
        predictedStatus: status,
        predictedHasRisk: status !== "aligned",
        latencyMs: Math.round((performance.now() - t0) * 100) / 100,
      };
    });
    const summary = computeMetrics(preds);
    const output = argValue("--output") || ".local/eval-offline";
    mkdirSync(".local", { recursive: true });
    writeFileSync(output + ".json", JSON.stringify({
      mode: "deterministic-only", capturedAt: new Date().toISOString(), overall: summary,
      bySplit: groupMetrics(preds, "split"), byCategory: groupMetrics(preds, "category"), byLanguage: groupMetrics(preds, "language"), cases: preds,
    }, null, 2) + "\n");
    console.log("Offline deterministic-only metrics:", JSON.stringify(summary, null, 2));
    return;
  }

  mkdirSync(".local", { recursive: true });
  const output = argValue("--output") || ".local/eval-live";
  // Load existing results when running --baseline-only to merge cleanly
  const prior =
    baselineOnly
      ? (JSON.parse(readFileSync(output + ".json", "utf8")) as {
          capturedAt: string;
          pakkaV2: { cases: Prediction[] };
        })
      : null;

  if (prior && prior.pakkaV2.cases.map(c => c.id).join() !== cases.map(c => c.id).join()) throw new Error("Baseline must use the same cases.");
  // Live full PAKKA? v2 pipeline evaluation
  const pakkaPreds = baselineOnly && prior
    ? prior.pakkaV2.cases
    : await runPool(cases, concurrency, async (c) => {
    const t0 = Date.now();
    try {
      const res = await withRetry(() =>
        compare({
          a: { text: c.a, language: c.language },
          b: { text: c.b, language: "en" },
        }),
      );
      const predictedStatus = aggregateStatus(res.terms.map((t) => t.status));
      const pred: Prediction = {
        id: c.id,
        split: c.split,
        category: c.category,
        language: c.language,
        expectedStatus: c.expectedStatus,
        expectedHasRisk: c.expectedHasRisk,
        predictedStatus,
        predictedHasRisk: predictedStatus !== "aligned",
        latencyMs: Date.now() - t0,
        auditStatus: res.meta.auditStatus,
        prismStatus: res.meta.prismStatus,
      };
      console.log(
        `[pakka] ${c.id} (${c.split}/${c.category}/${c.language}) exp=${c.expectedStatus} got=${predictedStatus} ${pred.latencyMs}ms`,
      );
      return pred;
    } catch (e) {
      const msg = "Request failed (" + ((e as { statusCode?: number }).statusCode ?? "transport or validation") + ")";
      console.error(`[pakka] ${c.id} ERROR: ${msg}`);
      return {
        id: c.id,
        split: c.split,
        category: c.category,
        language: c.language,
        expectedStatus: c.expectedStatus,
        expectedHasRisk: c.expectedHasRisk,
        predictedStatus: "needs_confirmation" as TermStatus,
        predictedHasRisk: true,
        latencyMs: Date.now() - t0,
        error: msg,
      };
    }
  });

  // Live Sarvam 105B-only baseline ablation
  let baselinePreds: Prediction[] = [];
  if (!skipBaseline || baselineOnly) {
    baselinePreds = await runPool(cases, concurrency, async (c) => {
      const t0 = Date.now();
      try {
        const res = await withRetry(() =>
          compareBaseline105b({
            a: { text: c.a, language: c.language },
            b: { text: c.b, language: "en" },
          }),
        );
        const predictedStatus = aggregateStatus(res.terms.map((t) => t.status));
        const pred: Prediction = {
          id: c.id,
          split: c.split,
          category: c.category,
          language: c.language,
          expectedStatus: c.expectedStatus,
          expectedHasRisk: c.expectedHasRisk,
          predictedStatus,
          predictedHasRisk: predictedStatus !== "aligned",
          latencyMs: Date.now() - t0,
        };
        console.log(
          `[105b]  ${c.id} (${c.split}/${c.category}/${c.language}) exp=${c.expectedStatus} got=${predictedStatus} ${pred.latencyMs}ms`,
        );
        return pred;
      } catch (e) {
        const msg = "Request failed (" + ((e as { statusCode?: number }).statusCode ?? "transport or validation") + ")";
        console.error(`[105b]  ${c.id} ERROR: ${msg}`);
        return {
          id: c.id,
          split: c.split,
          category: c.category,
          language: c.language,
          expectedStatus: c.expectedStatus,
          expectedHasRisk: c.expectedHasRisk,
          predictedStatus: "needs_confirmation" as TermStatus,
          predictedHasRisk: true,
          latencyMs: Date.now() - t0,
          error: msg,
        };
      }
    });
  }

  const report = {
    capturedAt: new Date().toISOString(),
    dataset: {
      path: "eval/cases.json",
      totalCases: cases.length,
      split: splitArg,
      devCount: cases.filter((c) => c.split === "dev").length,
      heldoutCount: cases.filter((c) => c.split === "heldout").length,
    },
    pakkaV2: {
      overall: computeMetrics(pakkaPreds),
      bySplit: groupMetrics(pakkaPreds, "split"),
      byCategory: groupMetrics(pakkaPreds, "category"),
      byLanguage: groupMetrics(pakkaPreds, "language"),
      cases: pakkaPreds,
    },
    ...(baselinePreds.length
      ? {
          baseline105b: {
            overall: computeMetrics(baselinePreds),
            bySplit: groupMetrics(baselinePreds, "split"),
            byCategory: groupMetrics(baselinePreds, "category"),
            byLanguage: groupMetrics(baselinePreds, "language"),
            cases: baselinePreds,
          },
        }
      : {}),
  };

  writeFileSync(output + ".json", JSON.stringify(report, null, 2) + "\n");

  const pct = (n: number | null) =>
    n === null ? "n/a" : `${(n * 100).toFixed(1)}%`;
  const lines = [
    `# PAKKA? Evaluation Report`,
    ``,
    `Captured: **${report.capturedAt}** · Dataset: [eval/cases.json](../eval/cases.json) (${cases.length} cases: ${report.dataset.devCount} dev / ${report.dataset.heldoutCount} held-out)`,
    ``,
    `## Overall Comparison`,
    ``,
    `| Pipeline | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN | Mean ms | p95 ms |`,
    `| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
    `| **PAKKA? v2** (105B + deterministic + Prism + GLM audit) | ${report.pakkaV2.overall.evaluated}/${report.pakkaV2.overall.total} | ${pct(report.pakkaV2.overall.precision)} | ${pct(report.pakkaV2.overall.recall)} | ${pct(report.pakkaV2.overall.f1)} | ${pct(report.pakkaV2.overall.exactStatusAccuracy)} | ${report.pakkaV2.overall.fp} | ${report.pakkaV2.overall.fn} | ${report.pakkaV2.overall.meanLatencyMs} | ${report.pakkaV2.overall.p95LatencyMs} |`,
  ];
  if (report.baseline105b) {
    const b = report.baseline105b.overall;
    lines.push(
      `| Sarvam 105B alone (baseline) | ${b.evaluated}/${b.total} | ${pct(b.precision)} | ${pct(b.recall)} | ${pct(b.f1)} | ${pct(b.exactStatusAccuracy)} | ${b.fp} | ${b.fn} | ${b.meanLatencyMs} | ${b.p95LatencyMs} |`,
    );
  }
  lines.push(
    ``,
    `## Split Breakdown (PAKKA? v2)`,
    ``,
    `| Split | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |`,
    `| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...Object.entries(report.pakkaV2.bySplit).map(
      ([k, m]) =>
        `| ${k} | ${m.evaluated}/${m.total} | ${pct(m.precision)} | ${pct(m.recall)} | ${pct(m.f1)} | ${pct(m.exactStatusAccuracy)} | ${m.fp} | ${m.fn} |`,
    ),
    ``,
    `## Category Breakdown (PAKKA? v2)`,
    ``,
    `| Category | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |`,
    `| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...Object.entries(report.pakkaV2.byCategory).map(
      ([k, m]) =>
        `| ${k} | ${m.evaluated}/${m.total} | ${pct(m.precision)} | ${pct(m.recall)} | ${pct(m.f1)} | ${pct(m.exactStatusAccuracy)} | ${m.fp} | ${m.fn} |`,
    ),
    ``,
    `## Language Breakdown (PAKKA? v2)`,
    ``,
    `| Language | Evaluated | Precision | Recall | F1 | Exact 5-class | FP | FN |`,
    `| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |`,
    ...Object.entries(report.pakkaV2.byLanguage).map(
      ([k, m]) =>
        `| ${k} | ${m.evaluated}/${m.total} | ${pct(m.precision)} | ${pct(m.recall)} | ${pct(m.f1)} | ${pct(m.exactStatusAccuracy)} | ${m.fp} | ${m.fn} |`,
    ),
  );

  writeFileSync(output + ".md", lines.join("\n") + "\n");
  console.log("Wrote results to " + output);
  console.log("PAKKA? v2 overall:", JSON.stringify(report.pakkaV2.overall));
  if (report.baseline105b) {
    console.log("105B alone overall:", JSON.stringify(report.baseline105b.overall));
  }
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
