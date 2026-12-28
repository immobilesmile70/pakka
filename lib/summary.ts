import type { Comparison, TermStatus } from "./compare";
export type Row = Comparison["terms"][number] & { value: string };

export function isResolved(row: Pick<Row, "value">) {
  return !!row.value.trim();
}

export function canAutoAccept(
  row: Pick<
    Comparison["terms"][number],
    "status" | "a" | "b" | "confidence" | "reviewFlag"
  >,
) {
  return (
    row.status === "aligned" &&
    !!row.a.trim() &&
    !!row.b.trim() &&
    row.confidence >= 0.65 &&
    !row.reviewFlag
  );
}

export function statusRank(status: TermStatus) {
  switch (status) {
    case "conflicting":
      return 0;
    case "missing":
      return 1;
    case "ambiguous":
      return 2;
    case "needs_confirmation":
      return 3;
    case "aligned":
      return 4;
  }
}

export function issues(rows: Row[]) {
  return rows
    .filter((row) => !row.value.trim())
    .map(
      (t) =>
        t.topic +
        " (" +
        t.status +
        "). Participant A says " +
        (t.a || "nothing about this") +
        ". Participant B says " +
        (t.b || "nothing about this") +
        "." +
        (t.explanation ? " " + t.explanation : "") +
        " " +
        t.question,
    )
    .join("\n");
}

export function summary(rows: Row[]) {
  return rows.map((t) => t.topic + " – " + t.value.trim() + ".").join("\n");
}
