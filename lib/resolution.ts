import {
  compareDeterministic,
  enrichFinancialImpacts,
  checkResolutionDraft,
  formatMoney,
  hasMultipleAmounts,
  parseMoney,
} from "./analysis";
import { statusRank, type Row } from "./summary";
import type { Role } from "./rooms";

export type Proposal = {
  id: string;
  index: number;
  value: string;
  by: Role;
  version: number;
  approvals: Record<Role, boolean>;
  createdAt: string;
  inReplyTo?: string | null;
  idempotencyKey?: string | null;
};

export type Decision =
  | {
      action: "update";
      index: number;
      value: string;
      confirmSend?: boolean;
      expectedProposalId?: string | null;
      idempotencyKey?: string;
      version?: number;
    }
  | {
      action: "send_proposal";
      index: number;
      value: string;
      expectedProposalId?: string | null;
      idempotencyKey?: string;
      version?: number;
    }
  | {
      action: "approve" | "dismiss" | "withdraw" | "decline";
      proposalId?: string;
      idempotencyKey?: string;
    };

function newProposalId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return "prop_" + globalThis.crypto.randomUUID().slice(0, 12);
  }
  return "prop_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * Ensures older persisted proposals loaded from Redis/file always have stable
 * id and version metadata without breaking existing room records.
 */
export function normalizeProposal(
  proposal: Partial<Proposal> | null | undefined,
  roomVersion: number,
): Proposal | null {
  if (!proposal || typeof proposal.index !== "number" || typeof proposal.value !== "string") {
    return null;
  }
  return {
    id: proposal.id || `legacy-v${roomVersion}-${proposal.index}`,
    index: proposal.index,
    value: proposal.value,
    by: proposal.by === "b" ? "b" : "a",
    version: typeof proposal.version === "number" ? proposal.version : roomVersion,
    approvals: {
      a: !!proposal.approvals?.a,
      b: !!proposal.approvals?.b,
    },
    createdAt: proposal.createdAt || new Date(0).toISOString(),
    inReplyTo: proposal.inReplyTo ?? null,
    idempotencyKey: proposal.idempotencyKey ?? null,
  };
}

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
    hasMultipleAmounts(value) ||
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
// Only an explicit approval event from BOTH participants on the same proposal
// version can reach the commit branch.
export function decide(
  rows: Row[],
  proposal: Proposal | null,
  role: Role,
  command: Decision,
) {
  if (command.action === "update" || command.action === "send_proposal") {
    const { index } = command;
    const value = command.value.trim();
    if (!rows[index] || !value || value.length > 400) {
      return {
        ok: false,
        code: "invalid_wording" as const,
        error: "Review the current term and enter valid wording.",
      } as const;
    }
    if (proposal && proposal.index !== index) {
      return {
        ok: false,
        code: "different_issue_pending" as const,
        error: "A proposal is already pending on another term. Review it first.",
      } as const;
    }
    if (command.expectedProposalId !== undefined) {
      if (command.expectedProposalId === null && proposal) {
        return {
          ok: false,
          code: "concurrent_proposal" as const,
          error:
            proposal.by !== role
              ? `Participant ${proposal.by.toUpperCase()} sent a proposal just before yours. Review their wording or suggest a change.`
              : "You already have a proposal waiting for confirmation.",
        } as const;
      }
      if (
        command.expectedProposalId !== null &&
        (!proposal || proposal.id !== command.expectedProposalId)
      ) {
        return {
          ok: false,
          code: proposal ? ("stale_proposal" as const) : ("proposal_withdrawn" as const),
          error: proposal
            ? "That proposal was replaced. Review the latest wording before countering."
            : "That proposal is no longer pending. You can send a fresh proposal.",
        } as const;
      }
    }
    const check = checkResolutionDraft(
      rows[index].topic,
      value,
      rows.filter((_, i) => i !== index),
    );
    const confirmSend =
      command.action === "send_proposal" || Boolean(command.confirmSend);
    const created: Proposal = {
      id: newProposalId(),
      index,
      value,
      by: role,
      version: command.version ?? 1,
      approvals: confirmSend
        ? { a: role === "a", b: role === "b" }
        : { a: false, b: false },
      createdAt: new Date().toISOString(),
      inReplyTo: proposal?.id ?? null,
      idempotencyKey: command.idempotencyKey ?? null,
    };
    return {
      ok: true,
      action: confirmSend
        ? proposal
          ? ("counteroffer_sent" as const)
          : ("proposal_sent" as const)
        : ("request_confirmation" as const),
      proposal: created,
      replaced: proposal,
      check,
    } as const;
  }

  if (!proposal || !rows[proposal.index]) {
    return {
      ok: false,
      code: "proposal_withdrawn" as const,
      error: "There is no pending proposal.",
    } as const;
  }

  if (command.proposalId && proposal.id !== command.proposalId) {
    return {
      ok: false,
      code: "stale_proposal" as const,
      error: "This proposal was replaced by a newer version. Review the latest wording.",
    } as const;
  }

  if (command.action === "withdraw") {
    if (proposal.by !== role) {
      return {
        ok: false,
        code: "not_sender" as const,
        error: "Only the participant who sent this proposal can withdraw it.",
      } as const;
    }
    return {
      ok: true,
      action: "withdrawn" as const,
      proposal: null,
      withdrawn: proposal,
    } as const;
  }

  if (command.action === "decline") {
    return {
      ok: true,
      action: "declined" as const,
      proposal: null,
      declined: proposal,
    } as const;
  }

  if (command.action === "dismiss") {
    return { ok: true, action: "dismiss" as const, proposal: null } as const;
  }

  if (command.action !== "approve") {
    return {
      ok: false,
      code: "unknown_decision" as const,
      error: "Unknown decision.",
    } as const;
  }

  // Idempotent if this participant already approved this exact proposal.
  if (proposal.approvals[role]) {
    const other: Role = role === "a" ? "b" : "a";
    if (!proposal.approvals[other]) {
      return {
        ok: true,
        action: "await_other" as const,
        proposal,
      } as const;
    }
  }

  const approvals = { ...proposal.approvals, [role]: true };
  if (!approvals.a || !approvals.b) {
    return {
      ok: true,
      action: "await_other" as const,
      proposal: { ...proposal, approvals },
    } as const;
  }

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
    action: "apply" as const,
    proposal: null,
    rows: updated,
    applied: proposal,
    next: nextIssue(updated),
  } as const;
}
