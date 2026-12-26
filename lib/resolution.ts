import {
  compareDeterministic,
  enrichFinancialImpacts,
  checkResolutionDraft,
  formatMoney,
  parseMoney,
} from "./analysis";
import { statusRank, type Row } from "./summary";
import type { Role } from "./rooms";

export type Proposal = {
  index: number;
  value: string;
  by: Role;
  approvals: Record<Role, boolean>;
};

export type Decision =
  | { action: "update"; index: number; value: string }
  | { action: "approve" | "dismiss" };

export function nextIssue(rows: Row[], after?: number) {
  const open = rows
    .map((r, i) => ({ r, i }))
    .filter(({ r }) => !r.value.trim())
    .sort((a, b) => statusRank(a.r.status) - statusRank(b.r.status));
  if (!open.length) return undefined;
  const pos = open.findIndex(({ i }) => i === after);
  return open[(pos + 1) % open.length]?.i;
}

export function calculate(value: string) {
  const money = parseMoney(value);
  if (
    !money ||
    money.taxMode !== "exclusive" ||
    !money.gstRate ||
    money.gstRate > 100
  )
    return;
  const { amount, gstRate, currency } = money;
  const tax = Math.round(amount * gstRate) / 100;
  return {
    total: formatMoney(amount + tax, currency),
    formula:
      formatMoney(amount, currency) +
      " + " +
      formatMoney(tax, currency) +
      " (" +
      gstRate +
      "% GST)",
  };
}

// Shared by the local turn-taking flow and the authenticated room endpoint.
// Only an explicit approval event can reach the commit branch.
export function decide(
  rows: Row[],
  proposal: Proposal | null,
  role: Role,
  command: Decision,
) {
  if (command.action === "update") {
    const { index } = command;
    const value = command.value.trim();
    if (
      !rows[index] ||
      !value ||
      value.length > 400 ||
      (proposal && proposal.index !== index)
    )
      return {
        ok: false,
        error: "Review the current term and enter valid wording.",
      } as const;
    const check = checkResolutionDraft(
      rows[index].topic,
      value,
      rows.filter((_, i) => i !== index),
    );
    return {
      ok: true,
      action: "request_confirmation",
      proposal: { index, value, by: role, approvals: { a: false, b: false } },
      check,
    } as const;
  }
  if (!proposal || !rows[proposal.index])
    return { ok: false, error: "There is no pending change." } as const;
  if (command.action === "dismiss")
    return { ok: true, action: "dismiss", proposal: null } as const;
  if (command.action !== "approve")
    return { ok: false, error: "Unknown decision." } as const;
  const approvals = { ...proposal.approvals, [role]: true };
  if (!approvals.a || !approvals.b)
    return {
      ok: true,
      action: "await_other",
      proposal: { ...proposal, approvals },
    } as const;
  const committed = rows.map((row, i) =>
    i === proposal.index ? { ...row, value: proposal.value } : row,
  );
  // Derive dependent amounts from current agreed bases. Keep the original
  // quotations and classifications intact for evidence and audit.
  const recalculated = enrichFinancialImpacts(
    committed.map((row) =>
      row.value
        ? { ...row, status: "aligned" as const, a: row.value, b: row.value }
        : {
            ...row,
            financialImpact: compareDeterministic(row).financialImpact,
          },
    ),
  );
  const updated = committed.map((row, i) =>
    row.value
      ? row
      : { ...row, financialImpact: recalculated[i].financialImpact },
  );
  return {
    ok: true,
    action: "apply",
    proposal: null,
    rows: updated,
    applied: proposal,
    next: nextIssue(updated),
  } as const;
}
