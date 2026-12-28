import type { Role } from "./rooms";
import type { Proposal } from "./resolution";
import { issues, type Row } from "./summary";

export type MediationState =
  | "ready"
  | "listening"
  | "processing"
  | "drafting"
  | "awaiting_local_confirmation"
  | "sending_proposal"
  | "awaiting_remote_confirmation"
  | "incoming_proposal"
  | "accepting_proposal"
  | "counteroffer"
  | "resolved"
  | "reconnecting"
  | "error";

export type MediationMode = "online_room" | "in_person";

export type LocalDraft = {
  index: number;
  value: string;
  inReplyTo?: string | null;
  source?: string;
};

export type AuthorizedAction =
  | "discuss"
  | "draft_proposal"
  | "edit_draft"
  | "cancel_draft"
  | "confirm_send_proposal"
  | "withdraw_proposal"
  | "accept_proposal"
  | "counteroffer"
  | "decline_proposal"
  | "retry"
  | "switch_speaker";

export type DeriveInput = {
  mode: MediationMode;
  role: Role;
  serverProposal: Proposal | null;
  localDraft: LocalDraft | null;
  counteringProposalId: string | null;
  justResolved: boolean;
  reconnecting: boolean;
  hasError: boolean;
  sendingProposal: boolean;
  acceptingProposal: boolean;
  recording: boolean;
  processing: boolean;
  drafting: boolean;
};

/**
 * Pure, deterministic mediation state machine.
 * Precedence keeps authoritative server handoff states intact while surfacing
 * active mutations, local drafts, connectivity issues, and transient feedback.
 */
export function deriveMediationState(input: DeriveInput): MediationState {
  if (input.sendingProposal) return "sending_proposal";
  if (input.acceptingProposal) return "accepting_proposal";
  if (input.justResolved && !input.serverProposal) return "resolved";

  const p = input.serverProposal;
  if (p) {
    const other: Role = input.role === "a" ? "b" : "a";
    if (input.mode === "online_room") {
      // Sender explicitly confirmed sending; waiting for remote decision.
      if (p.approvals[input.role] && !p.approvals[other]) {
        return input.reconnecting
          ? "reconnecting"
          : "awaiting_remote_confirmation";
      }
      // Recipient received a locked proposal from the other participant.
      if (p.by !== input.role && p.approvals[p.by] && !p.approvals[input.role]) {
        if (input.counteringProposalId === p.id) {
          if (input.localDraft) return "awaiting_local_confirmation";
          if (input.recording) return "listening";
          if (input.drafting) return "drafting";
          if (input.processing) return "processing";
          if (input.hasError) return "error";
          if (input.reconnecting) return "reconnecting";
          return "counteroffer";
        }
        return input.reconnecting ? "reconnecting" : "incoming_proposal";
      }
    } else {
      // In-person turn-taking flow preserves both confirmations on one device.
      if (p.approvals[input.role] && !p.approvals[other]) {
        return "awaiting_remote_confirmation";
      }
      return "incoming_proposal";
    }
  }

  if (input.localDraft) {
    if (input.recording) return "listening";
    if (input.processing) return "processing";
    if (input.hasError) return "error";
    return "awaiting_local_confirmation";
  }

  if (input.reconnecting) return "reconnecting";
  if (input.recording) return "listening";
  if (input.drafting) return "drafting";
  if (input.processing) return "processing";
  if (input.hasError) return "error";
  return "ready";
}

export function authorizedActionsFor(
  state: MediationState,
  mode: MediationMode,
  role: Role,
  serverProposal: Proposal | null,
): AuthorizedAction[] {
  switch (state) {
    case "ready":
    case "error":
      return mode === "in_person"
        ? ["discuss", "draft_proposal", "switch_speaker", "retry"]
        : ["discuss", "draft_proposal", "retry"];
    case "listening":
    case "processing":
    case "drafting":
      return ["discuss", "draft_proposal"];
    case "awaiting_local_confirmation":
      return ["confirm_send_proposal", "edit_draft", "cancel_draft"];
    case "sending_proposal":
    case "accepting_proposal":
    case "resolved":
      return [];
    case "awaiting_remote_confirmation":
      return serverProposal?.by === role || mode === "in_person"
        ? ["withdraw_proposal", "retry"]
        : ["retry"];
    case "incoming_proposal":
      return ["accept_proposal", "counteroffer", "decline_proposal"];
    case "counteroffer":
      return ["discuss", "draft_proposal", "decline_proposal"];
    case "reconnecting":
      return ["retry"];
  }
}

export type MediatorContext = {
  mode: MediationMode;
  participantRole: Role;
  participant: "Participant A" | "Participant B";
  otherParticipant: "Participant A" | "Participant B";
  issueIndex: number | null;
  issueTopic: string;
  agreementVersion: number;
  proposalId: string | null;
  currentProposal: string | null;
  proposalBy: Role | null;
  awaitingConfirmation: boolean;
  nextActor: "Participant A" | "Participant B" | "both" | "none";
  mediationState: MediationState;
  authorizedActions: AuthorizedAction[];
};

export function buildMediatorContext(params: {
  mode: MediationMode;
  role: Role;
  rows: Row[];
  issueIndex?: number;
  version: number;
  serverProposal: Proposal | null;
  localDraft: LocalDraft | null;
  state: MediationState;
}): MediatorContext {
  const { mode, role, rows, issueIndex, version, serverProposal, localDraft, state } =
    params;
  const other: Role = role === "a" ? "b" : "a";
  const label = (r: Role) => (r === "a" ? "Participant A" : "Participant B");
  const activeIdx =
    serverProposal?.index ?? localDraft?.index ?? issueIndex ?? null;
  const topic = activeIdx !== null ? (rows[activeIdx]?.topic ?? "") : "";
  const proposal = serverProposal ?? null;
  const awaitingConfirmation =
    state === "awaiting_local_confirmation" ||
    state === "awaiting_remote_confirmation" ||
    state === "incoming_proposal";

  let nextActor: MediatorContext["nextActor"] = label(role);
  if (state === "resolved") nextActor = "none";
  else if (state === "awaiting_remote_confirmation") nextActor = label(other);
  else if (state === "incoming_proposal") nextActor = label(role);
  else if (mode === "in_person" && !proposal) nextActor = "both";

  return {
    mode,
    participantRole: role,
    participant: label(role),
    otherParticipant: label(other),
    issueIndex: activeIdx,
    issueTopic: topic,
    agreementVersion: version,
    proposalId: proposal?.id ?? null,
    currentProposal: proposal?.value ?? localDraft?.value ?? null,
    proposalBy: proposal?.by ?? (localDraft ? role : null),
    awaitingConfirmation,
    nextActor,
    mediationState: state,
    authorizedActions: authorizedActionsFor(state, mode, role, proposal),
  };
}

/**
 * Builds agent_variables for Sarvam Voice Agents while keeping `unresolved_issues`
 * compatible with the deployed v1 mediator agent.
 */
export function buildVoiceAgentVariables(
  rows: Row[],
  ctx: MediatorContext,
): Record<string, string> {
  const unresolved = issues(rows);
  const header =
    ctx.mode === "online_room"
      ? [
          `Session context: You are speaking only to ${ctx.participant} in an online room (agreement v${ctx.agreementVersion}, state: ${ctx.mediationState}).`,
          `Never imply that you have spoken to or checked with ${ctx.otherParticipant}.`,
          `Ask one short question about the current issue. If wording is clear, direct the speaker to review and tap Send. Never claim to send, approve or contact anyone. Wait for the app and do not repeat the question.`,
          ctx.issueTopic ? `Current issue: ${ctx.issueTopic}.` : "",
          ctx.currentProposal
            ? `Current proposal: "${ctx.currentProposal}".`
            : "",
        ]
          .filter(Boolean)
          .join(" ")
      : [
          `Session context: In-person shared device (agreement v${ctx.agreementVersion}). Current speaker: ${ctx.participant}. Require explicit confirmation from both Participant A and Participant B before resolving.`,
          ctx.issueTopic ? `Current issue: ${ctx.issueTopic}.` : "",
        ]
          .filter(Boolean)
          .join(" ");

  return {
    unresolved_issues: unresolved ? `${header}\n${unresolved}` : header,
    participant_role: ctx.participant,
    other_participant: ctx.otherParticipant,
    mediation_mode: ctx.mode,
    issue_topic: ctx.issueTopic,
    agreement_version: String(ctx.agreementVersion),
    proposal_id: ctx.proposalId ?? "",
    current_proposal: ctx.currentProposal ?? "",
    awaiting_confirmation: ctx.awaitingConfirmation ? "true" : "false",
    next_actor: ctx.nextActor,
    mediation_state: ctx.mediationState,
    authorized_actions: "discuss, suggest_verbatim_draft",
  };
}

export type StateExplanation = {
  what: string;
  who: string;
  next: string;
  recovery: string;
};

/**
 * Guarantees every mediation state communicates what is happening, who acts next,
 * what happens next, and how to recover if something fails.
 */
export function describeMediationState(
  state: MediationState,
  participant: string,
  other: string,
): StateExplanation {
  switch (state) {
    case "ready":
      return {
        what: "Ready to discuss this term.",
        who: participant,
        next: "Speak or type your proposed wording.",
        recovery: "If voice is unavailable, type directly in the input below.",
      };
    case "listening":
      return {
        what: "Listening to your message.",
        who: participant,
        next: "Stop recording when you finish speaking.",
        recovery: "If your microphone stops, type your wording instead.",
      };
    case "processing":
      return {
        what: "Reviewing your message.",
        who: "System",
        next: "A proposed wording or follow-up question will appear shortly.",
        recovery: "Tap Cancel to stop and edit your message.",
      };
    case "drafting":
      return {
        what: "Drafting exact wording from your reply.",
        who: "System",
        next: "You will review and confirm the wording before anything is sent.",
        recovery: "You can type the exact wording directly at any time.",
      };
    case "awaiting_local_confirmation":
      return {
        what: "Proposed wording ready for your review.",
        who: participant,
        next: `Confirm to send it to ${other} for their decision.`,
        recovery: "Edit or cancel the draft before sending.",
      };
    case "sending_proposal":
      return {
        what: `Locking this wording and sending it to ${other}.`,
        who: "Server",
        next: "You will enter the waiting screen once confirmed.",
        recovery: "If sending times out, retry safely without duplicating the proposal.",
      };
    case "awaiting_remote_confirmation":
      return {
        what: `Waiting for ${other}.`,
        who: other,
        next: `We'll continue automatically when ${other} responds.`,
        recovery: "You can withdraw this proposal if you need to revise it.",
      };
    case "incoming_proposal":
      return {
        what: `${other} sent a proposed wording.`,
        who: participant,
        next: "Accept the exact wording or suggest a change.",
        recovery: "Open Details to inspect original statements and evidence.",
      };
    case "accepting_proposal":
      return {
        what: "Recording your acceptance.",
        who: "Server",
        next: "Both devices will update simultaneously once saved.",
        recovery: "If the request fails, retry or refresh to verify the latest version.",
      };
    case "counteroffer":
      return {
        what: `Suggesting a change to ${other}'s proposal.`,
        who: participant,
        next: `Draft your counter-wording and confirm sending it to ${other}.`,
        recovery: "Return to the proposal at any time to accept it instead.",
      };
    case "resolved":
      return {
        what: "Both participants agreed on this term.",
        who: "Both participants",
        next: "Advancing to the next unresolved issue.",
        recovery: "Open All terms later if you need to revisit any agreed term.",
      };
    case "reconnecting":
      return {
        what: "Reconnecting to the room.",
        who: "System",
        next: "Your agreement state is saved on the server and will sync automatically.",
        recovery: "Tap Retry sync if the connection does not return shortly.",
      };
    case "error":
      return {
        what: "Something could not be completed.",
        who: participant,
        next: "Retry the action or use text input to continue.",
        recovery: "Refresh the room to recover the latest server state.",
      };
  }
}

export function createMutationKey(prefix = "mut"): string {
  const rand =
    typeof globalThis.crypto?.randomUUID === "function"
      ? globalThis.crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`;
}
