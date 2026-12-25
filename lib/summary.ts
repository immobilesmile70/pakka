import type { Comparison } from "./compare";
export type Row = Comparison["terms"][number] & { value: string };
export function issues(rows: Row[]) {
  return rows
    .filter((row) => !row.value.trim())
    .map(
      (t) =>
        t.topic +
        ". Participant A says " +
        (t.a || "nothing about this") +
        ". Participant B says " +
        (t.b || "nothing about this") +
        ". " +
        t.question,
    )
    .join("\n");
}
export function summary(rows: Row[]) {
  return rows.map((t) => t.topic + " – " + t.value.trim() + ".").join("\n");
}
