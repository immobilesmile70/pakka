"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronDown,
  Languages,
  LoaderCircle,
  Mic,
  Phone,
  RefreshCw,
  Send,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type { Language } from "../../lib/languages";
import { UI } from "../../lib/ui";
import { guideUI } from "../../lib/guide-ui";
import { handoffUI } from "../../lib/handoff-ui";
import { EXTRA_UI } from "../../lib/ui-extra";
import type { Role } from "../../lib/rooms";
import {
  calculate,
  nextIssue,
  type Decision,
  type Proposal,
} from "../../lib/resolution";
import {
  checkResolutionDraft,
  formatMoney,
  parseMoney,
} from "../../lib/analysis";
import {
  deriveMediationState,
  type LocalDraft,
  type MediationState,
} from "../../lib/mediation-state";
import { summary, type Row } from "../../lib/summary";
import { useRecorderCore } from "./VoiceCapture";
import { Presence, type Moment } from "./Presence";
import { Sheet } from "./Sheet";
import { ReadoutPanel } from "./ReadoutPanel";
import { deviceHeaders, message, post } from "../controls";

const ease = [0.22, 1, 0.36, 1] as const;

export type ResolvedBeat = {
  topic: string;
  value: string;
  version: number;
};

type Props = {
  transcript?: string;
  rows: Row[];
  index: number;
  version: number;
  proposal: Proposal | null;
  language: Language;
  dictateLanguage: Language;
  changeLanguage: (language: Language) => void;
  amplitudeRef: React.RefObject<number>;
  onRecording: (active: boolean) => void;
  inCall: boolean;
  room?: { id: string; role: Role; token: string };
  speaker: Role;
  setSpeaker: (role: Role) => void;
  localDraft: LocalDraft | null;
  onLocalDraftChange: (draft: LocalDraft | null) => void;
  counteringProposalId: string | null;
  onCounteringChange: (proposalId: string | null) => void;
  resolvedBeat: ResolvedBeat | null;
  onDismissResolved: () => void;
  reconnecting: boolean;
  onRetrySync?: () => void;
  onSyncRoom?: (room: unknown) => void;
  sendingProposal: boolean;
  acceptingProposal: boolean;
  onStateChange?: (state: MediationState) => void;
  onDecision: (
    command: Decision,
    role: Role,
    source?: string,
  ) => Promise<{ ok: boolean; action?: string; code?: string }>;
  onSelect: (index: number) => void;
  onAll: () => void;
  onDetails: () => void;
  onTalk?: () => void;
  onNext: () => void;
  demo?: boolean;
  onDemo?: () => void;
  busy: boolean;
  error: string;
  onClearError?: () => void;
  notice: string;
};

export function Guide(p: Props) {
  const {
    rows,
    index,
    version,
    language,
    proposal,
    room,
    busy,
    localDraft,
    onLocalDraftChange,
    counteringProposalId,
    onCounteringChange,
    resolvedBeat,
    onDismissResolved,
    reconnecting,
    sendingProposal,
    acceptingProposal,
  } = p;

  const reduceMotion = useReducedMotion();
  const isOnline = !!room;
  const mode = isOnline ? "online_room" : "in_person";
  const t = UI[language];
  const g = guideUI[language];
  const h = handoffUI[language];
  const tx = EXTRA_UI[language];
  const row = rows[index] ?? rows[0];

  const [reply, setReply] = useState("");
  const [reading, setReading] = useState(false);
  const [showOriginals, setShowOriginals] = useState(false);
  const [source, setSource] = useState(p.transcript ?? "");
  const [feedback, setFeedback] = useState("");
  const [translation, setTranslation] = useState("");
  const [translating, setTranslating] = useState(false);
  const [thinking, setThinking] = useState(false);
  const [drafting, setDrafting] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [handoffLock, setHandoffLock] = useState(false);
  const [facilitatorLine, setFacilitatorLine] = useState("");

  const ctrl = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const speaker: Role = room?.role ?? p.speaker;
  const actor: Role =
    room?.role ??
    (proposal?.approvals.a
      ? "b"
      : proposal?.approvals.b
        ? "a"
        : (proposal?.by ?? speaker));
  const other: Role = actor === "a" ? "b" : "a";
  const participant = (r: Role) =>
    r === "a" ? t.participantA : t.participantB;

  // Reset ephemeral per-issue state smoothly WITHOUT unmounting the Guide or Presence anchor.
  const prevIssueKey = useRef(`${index}:${proposal?.id ?? "none"}`);
  useEffect(() => {
    const nextKey = `${index}:${proposal?.id ?? "none"}`;
    if (prevIssueKey.current !== nextKey) {
      prevIssueKey.current = nextKey;
      setFeedback("");
      setFacilitatorLine("");
      setShowOriginals(false);
      setTranslation("");
      setReply("");
      if (!proposal) {
        onCounteringChange(null);
      } else if (proposal.id !== counteringProposalId) {
        // Clear stale counteroffer target if a new proposal arrived.
        if (counteringProposalId) onCounteringChange(null);
      }
      if (proposal && localDraft && !counteringProposalId) {
        onLocalDraftChange(null);
      }
    }
  }, [
    index,
    proposal,
    localDraft,
    counteringProposalId,
    onCounteringChange,
    onLocalDraftChange,
  ]);

  // Clear local reply when term index moves and there is no draft being edited.
  useEffect(() => {
    setReply("");
    setSource(p.transcript ?? "");
  }, [index, p.transcript]);

  useEffect(() => {
    if (!handoffLock) return;
    const timer = setTimeout(() => setHandoffLock(false), 650);
    return () => clearTimeout(timer);
  }, [handoffLock]);

  function silence() {
    const a = audio.current;
    if (a) {
      a.pause();
      URL.revokeObjectURL(a.src);
      audio.current = null;
    }
  }
  function interrupt() {
    ctrl.current?.abort();
    silence();
    setSpeaking(false);
    setThinking(false);
    setDrafting(false);
    setFeedback("");
  }
  useEffect(
    () => () => {
      ctrl.current?.abort();
      silence();
    },
    [],
  );

  // Clean up mic/audio automatically whenever entering a waiting or incoming decision screen.
  const rec = useRecorderCore({
    language: p.dictateLanguage,
    siteLanguage: language,
    dictate: false,
    amplitudeRef: p.amplitudeRef,
    onRecordingChange: p.onRecording,
    onText: (text) => {
      setSource(text);
      void send(text);
    },
  });

  const recording = rec.state === "recording";
  const unavailable = rec.state !== "ready";
  const problem = rec.error || feedback || p.error;

  const activeDraft =
    localDraft && localDraft.index === index ? localDraft : null;

  const mediationState = useMemo(
    () =>
      deriveMediationState({
        mode,
        role: actor,
        serverProposal: proposal,
        localDraft: activeDraft,
        counteringProposalId,
        justResolved: !!resolvedBeat,
        reconnecting,
        hasError: !!problem,
        sendingProposal: sendingProposal || withdrawing,
        acceptingProposal,
        recording,
        processing: thinking || rec.state === "loading",
        drafting,
      }),
    [
      mode,
      actor,
      proposal,
      activeDraft,
      counteringProposalId,
      resolvedBeat,
      reconnecting,
      problem,
      sendingProposal,
      withdrawing,
      acceptingProposal,
      recording,
      thinking,
      rec.state,
      drafting,
    ],
  );

  useEffect(() => {
    p.onStateChange?.(mediationState);
  }, [mediationState, p.onStateChange]);

  // Determine the focused visual screen mode.
  const isWaitingScreen =
    isOnline &&
    (mediationState === "awaiting_remote_confirmation" ||
      mediationState === "sending_proposal" ||
      (reconnecting && !!proposal && proposal.approvals[actor]));

  const isIncomingScreen =
    isOnline &&
    (mediationState === "incoming_proposal" ||
      mediationState === "accepting_proposal" ||
      (reconnecting &&
        !!proposal &&
        proposal.by !== actor &&
        !proposal.approvals[actor] &&
        counteringProposalId !== proposal.id));

  const isCountering =
    isOnline &&
    !!proposal &&
    proposal.by !== actor &&
    counteringProposalId === proposal.id;

  const isLocalConfirm = !!activeDraft && !isWaitingScreen && !isIncomingScreen;
  const isResolvedView = !!resolvedBeat && !proposal;
  const hideComposer = isWaitingScreen || isIncomingScreen || isResolvedView || (!isOnline && !!proposal);

  // Interrupt playback whenever switching into waiting/incoming screen.
  useEffect(() => {
    if (hideComposer) {
      rec.discard();
      ctrl.current?.abort();
      silence();
      setSpeaking(false);
      setThinking(false);
      setDrafting(false);
    }
  }, [hideComposer]);

  const displayedProposalValue =
    (isIncomingScreen || (isWaitingScreen && proposal?.approvals[actor]) ? proposal?.value : activeDraft?.value) ?? proposal?.value ?? row?.value ?? "";
  const price =
    displayedProposalValue &&
    (isLocalConfirm || isWaitingScreen || isIncomingScreen || !!proposal)
      ? calculate(displayedProposalValue)
      : undefined;
  const draftCheck =
    (isLocalConfirm || isIncomingScreen || (!!proposal && !isOnline)) &&
    displayedProposalValue
      ? checkResolutionDraft(
          row.topic,
          displayedProposalValue,
          rows.filter((_, i) => i !== index),
        )
      : undefined;

  const a = parseMoney(row.a);
  const b = parseMoney(row.b);
  const gstQuestion =
    a &&
    b &&
    a.currency === b.currency &&
    a.amount === b.amount &&
    [a.taxMode, b.taxMode].includes("exclusive") &&
    [a.taxMode, b.taxMode].includes("inclusive") &&
    /gst/i.test(row.a + row.b)
      ? g.gstQuestion(formatMoney(a.amount, a.currency))
      : null;

  const isDynamicQuestion =
    !proposal &&
    !activeDraft &&
    !isCountering &&
    !row.value &&
    !gstQuestion &&
    !!row.question;

  const question = isLocalConfirm
    ? facilitatorLine ||
      (price
        ? h.draftGstPrompt(price.total, participant(other))
        : h.draftPrompt(participant(other)))
    : isCountering
      ? h.counterQuestion
      : proposal && !isOnline
        ? proposal.approvals[actor]
          ? g.waitingAgree(participant(other))
          : price
            ? g.gstTotalConfirm(price.total)
            : g.isWordingRight
        : row.value
          ? g.changeAbout(row.topic)
          : gstQuestion || row.question || g.agreedOnFor(row.topic);

  const spokenText = (q: string) =>
    q +
    (isLocalConfirm || (proposal && !isOnline)
      ? "\n" + displayedProposalValue
      : "\n" +
        participant("a") +
        " · " +
        (row.a || t.notStated) +
        "\n" +
        participant("b") +
        " · " +
        (row.b || t.notStated));

  const next = nextIssue(rows, index);
  const pending = rows.filter((r) => !r.value.trim()).length;

  useEffect(() => {
    setTranslation("");
    setTranslating(false);
    if (language === "en" || !isDynamicQuestion || hideComposer) return;
    const abort = new AbortController();
    setTranslating(true);
    post("translate", { text: question, language }, abort.signal)
      .then((r) => r.json())
      .then((data) => {
        if (!abort.signal.aborted && typeof data.text === "string")
          setTranslation(data.text.trim());
      })
      .catch(() => {
        if (!abort.signal.aborted) setFeedback(g.translationUnavailable);
      })
      .finally(() => {
        if (!abort.signal.aborted) setTranslating(false);
      });
    return () => abort.abort();
  }, [
    language,
    isDynamicQuestion,
    question,
    hideComposer,
    g.translationUnavailable,
  ]);

  async function translateCurrentQuestion() {
    if (language === "en" || !question || translating) return;
    setTranslating(true);
    try {
      const data = await (
        await post("translate", { text: question, language })
      ).json();
      if (typeof data.text === "string") setTranslation(data.text.trim());
    } catch {
      setFeedback(g.translationUnavailable);
    } finally {
      setTranslating(false);
    }
  }

  async function listen() {
    const wasSpeaking = speaking;
    interrupt();
    if (wasSpeaking) return;
    const request = (ctrl.current = new AbortController());
    setThinking(true);
    try {
      const displayQ = translation || question;
      const speakLang: Language =
        !isDynamicQuestion || translation ? language : "en";
      const bytes = await (
        await post(
          "speak",
          { text: spokenText(displayQ), language: speakLang },
          request.signal,
        )
      ).blob();
      if (request.signal.aborted) return;
      const player = (audio.current = new Audio(URL.createObjectURL(bytes)));
      player.onended = () => {
        silence();
        setSpeaking(false);
      };
      await player.play();
      if (!request.signal.aborted) setSpeaking(true);
    } catch (e) {
      if (!request.signal.aborted) setFeedback(message(e));
    } finally {
      if (ctrl.current === request && !request.signal.aborted)
        setThinking(false);
    }
  }

  async function decide(
    command: Decision,
    by: Role = actor,
    transcript?: string,
  ) {
    interrupt();
    const outcome = await p.onDecision(command, by, transcript);
    if (outcome.ok) {
      setReply("");
      setFacilitatorLine("");
      if (
        command.action === "send_proposal" ||
        (command.action === "update" && command.confirmSend)
      ) {
        onLocalDraftChange(null);
        onCounteringChange(null);
      }
      if (outcome.action === "await_other") setHandoffLock(true);
    } else if (
      outcome.code === "concurrent_proposal" ||
      outcome.code === "proposal_withdrawn" ||
      outcome.code === "stale_proposal"
    ) {
      onLocalDraftChange(null);
      onCounteringChange(null);
    }
    return outcome;
  }

  async function handleConfirmSend() {
    if (!activeDraft || busy || sendingProposal) return;
    if (isOnline) {
      await decide(
        {
          action: "send_proposal",
          index: activeDraft.index,
          value: activeDraft.value,
          expectedProposalId: counteringProposalId ?? null,
        },
        actor,
        activeDraft.source,
      );
    } else {
      await decide(
        {
          action: "update",
          index: activeDraft.index,
          value: activeDraft.value,
        },
        actor,
        activeDraft.source,
      );
      onLocalDraftChange(null);
    }
  }

  async function handleWithdraw() {
    if (!proposal || withdrawing || busy) return;
    setWithdrawing(true);
    try {
      await decide(
        { action: "withdraw", proposalId: proposal.id },
        actor,
      );
    } finally {
      setWithdrawing(false);
    }
  }

  async function handleAcceptIncoming() {
    if (!proposal || acceptingProposal || busy) return;
    await decide(
      { action: "approve", proposalId: proposal.id },
      actor,
    );
  }

  async function send(text: string) {
    interrupt();
    p.onClearError?.();
    if (!text.trim() || busy || hideComposer) return;
    // Explicit send commands work without a model. A question or correction cannot send a draft.
    if (activeDraft && isOnline && /^(?:yes[, ]+)?(?:please )?send (?:it|this|the proposal)[.!]?$/i.test(text.trim())) {
      await handleConfirmSend();
      return;
    }
    setReply(text);
    setThinking(true);
    setDrafting(true);
    const request = (ctrl.current = new AbortController());
    try {
      const response = await fetch("/api/mediation/guide", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...deviceHeaders(),
          ...(room?.token ? { Authorization: "Bearer " + room.token } : {}),
        },
        body: JSON.stringify({
          stage: "resolve",
          text,
          index,
          language,
          version,
          mode,
          role: actor,
          mediationState,
          ...(activeDraft
            ? {
                localDraft: {
                  index: activeDraft.index,
                  value: activeDraft.value,
                },
              }
            : {}),
          ...(proposal ? { proposalId: proposal.id } : {}),
          ...(room?.token
            ? { room: room.id }
            : {
                terms: rows.map(({ topic, a, b, value }) => ({
                  topic,
                  a,
                  b,
                  value,
                })),
                draft: activeDraft?.value ?? proposal?.value,
              }),
        }),
        signal: AbortSignal.any([request.signal, AbortSignal.timeout(60000)]),
      });
      const action = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok || !action.ok) {
        if (action.room) {
          p.onSyncRoom?.(action.room);
          onLocalDraftChange(null);
          onCounteringChange(null);
        }
        throw new Error(action.error || g.tryAgain);
      }
      if (action.version !== version || !rows[action.index])
        throw new Error(g.reviewCurrentTerm);

      if (action.action === "propose") {
        if (action.index !== index || !action.value?.trim() || action.value.length > 400)
          throw new Error(g.exactWordingPrompt);
        if (isOnline) {
          // Stage as a local draft first; Participant A explicitly confirms sending!
          onLocalDraftChange({
            index: action.index,
            value: action.value,
            inReplyTo: counteringProposalId ?? null,
            source: text,
          });
          setFacilitatorLine(
            h.draftPrompt(participant(other)),
          );
          setReply("");
          return;
        }
        // In-person mode routes straight into turn-taking proposal confirmation.
        const res = await decide(
          { action: "update", index: action.index, value: action.value },
          actor,
          text,
        );
        if (res.ok) setReply("");
        return;
      }

      if (action.action === "cancel_draft") {
        onLocalDraftChange(null);
        setFacilitatorLine("");
        setReply("");
        return;
      }

      if (action.action === "counteroffer" && proposal && isOnline) {
        onCounteringChange(proposal.id);
        setReply("");
        setFacilitatorLine(h.counterQuestion);
        return;
      }

      if (action.action === "close") {
        onLocalDraftChange(null);
        if (isCountering) onCounteringChange(null);
        setReply("");
        return;
      }

      if (action.action === "repeat") {
        setReply("");
        void listen();
        return;
      }

      if (action.action === "revisit") {
        if (proposal || activeDraft) {
          setFeedback(g.agreeOrDismissFirst);
          return;
        }
        setReply("");
        p.onSelect(action.index);
        return;
      }

      if (action.action === "next" || action.action === "review") {
        if (proposal || activeDraft) {
          setFeedback(g.agreeOrDismissFirst);
          return;
        }
        if (next !== undefined && next === index) {
          setFeedback(g.needsWordingBoth);
          return;
        }
        setReply("");
        p.onNext();
        return;
      }

      if (action.action === "summary") {
        setReply("");
        setReading(true);
        return;
      }

      setFeedback(
        (activeDraft
            ? h.draftPrompt(participant(other))
            : proposal
              ? g.useApproveOrChange
              : g.exactWordingPrompt),
      );
    } catch (e) {
      if (!request.signal.aborted) setFeedback(message(e));
    } finally {
      if (ctrl.current === request && !request.signal.aborted) {
        setThinking(false);
        setDrafting(false);
      }
    }
  }

  // Pick one participant's original statement cleanly as a draft (zero modal needed).
  function pickSideWording(text: string) {
    if (!text.trim() || busy || hideComposer) return;
    p.onClearError?.();
    interrupt();
    if (isOnline) {
      onLocalDraftChange({
        index,
        value: text.trim(),
        inReplyTo: counteringProposalId ?? null,
      });
      setFacilitatorLine(h.draftPrompt(participant(other)));
    } else {
      void decide({ action: "update", index, value: text.trim() }, actor);
    }
  }

  const presenceState: Moment = (() => {
    switch (mediationState) {
      case "resolved":
        return "resolved";
      case "awaiting_remote_confirmation":
      case "sending_proposal":
        return "waiting_remote";
      case "incoming_proposal":
      case "accepting_proposal":
        return "incoming";
      case "awaiting_local_confirmation":
      case "drafting":
        return "drafting";
      case "listening":
        return "listening";
      case "processing":
        return "thinking";
      case "reconnecting":
        return "reconnecting";
      case "error":
        return "error";
      default:
        return speaking ? "speaking" : "waiting";
    }
  })();

  const screenKey = isResolvedView
    ? `resolved-${resolvedBeat.version}`
    : isWaitingScreen
      ? `waiting-${proposal?.id ?? "send"}`
      : isIncomingScreen
        ? `incoming-${proposal?.id ?? "recv"}`
        : isLocalConfirm
          ? `draft-${activeDraft.index}`
          : isCountering
            ? `counter-${proposal.id}-${index}`
            : `issue-${index}`;

  const disabled = unavailable || busy || sendingProposal || acceptingProposal;

  return (
    <div
      className={
        "guide stage--clarify" +
        (isWaitingScreen ? " is-waiting-screen" : "") +
        (isIncomingScreen ? " is-incoming-screen" : "") +
        (isResolvedView ? " is-resolved-screen" : "")
      }
      data-mediation-state={mediationState}
    >
      <span className="sr-only" role="status" aria-atomic="true">
        {isIncomingScreen && proposal ? h.proposalFrom(participant(proposal.by)) + " · " + row.topic + " · " + proposal.value : isWaitingScreen ? (proposal?.approvals[actor] ? h.waitingHeadline(participant(other)) : h.sendingProposal) : isResolvedView ? h.agreedHeadline(resolvedBeat.topic) : ""}
      </span>
      {/* Persistent visual anchor: never unmounts across states */}
      <Presence state={presenceState} amplitudeRef={p.amplitudeRef} />

      {/* Reconnecting banner (calm, keeps current state intact) */}
      <AnimatePresence initial={false}>
        {reconnecting && (
          <motion.div
            key="reconnecting-banner"
            className="reconnect-banner"
            role="status"
            aria-live="polite"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease }}
          >
            <div>
              <strong>{h.reconnectingTitle}</strong>
              <span>{h.reconnectingSub}</span>
            </div>
            {p.onRetrySync && (
              <button
                type="button"
                className="text-action"
                onClick={p.onRetrySync}
              >
                <RefreshCw size={14} />
                {h.retrySync}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main choreographed stage content */}
      <motion.div className="guide-stage-slot" layout="position" transition={{layout:{ duration:0.25, ease }}}>
        <AnimatePresence mode="wait" initial={false}>
          {/* 1. Brief Resolved Confirmation Beat */}
          {isResolvedView ? (
            <motion.div
              key={screenKey}
              className="guide-phase guide-phase--resolved"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.3, ease }}
            >
              <motion.div
                className="resolved-seal"
                aria-hidden="true"
                initial={{ scale: 0.6, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 380, damping: 24 }}
              >
                <Check size={24} strokeWidth={2.5} />
              </motion.div>
              <h1 className="guide-title" aria-live="polite">
                {h.agreedHeadline(resolvedBeat.topic)}
              </h1>
              <motion.p className="proposal-hero-value is-agreed" layoutId="proposal-wording">
                {resolvedBeat.value}
              </motion.p>
              <p className="guide-note">{h.advancingNext}</p>
              <button
                type="button"
                className="text-action"
                onClick={onDismissResolved}
              >
                {h.continueNow}
              </button>
            </motion.div>
          ) : /* 2. Dedicated Outgoing Waiting Screen (Online Room) */
          isWaitingScreen ? (
            <motion.div
              key={screenKey}
              className="guide-phase guide-phase--waiting"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.36, ease }}
            >
              <h1 className="guide-title" aria-live="polite">
                {sendingProposal && !proposal?.approvals[actor]
                  ? h.sendingProposal
                  : h.waitingHeadline(participant(other))}
              </h1>

              {displayedProposalValue && (
                <motion.div
                  layoutId="proposal-wording"
                  className="proposal-hero"
                  transition={{ type: "spring", stiffness: 320, damping: 32 }}
                >
                  <p className="proposal-hero-value">
                    {displayedProposalValue}
                  </p>
                  {price && (
                    <span className="proposal-hero-math">
                      {price.formula} = <b>{price.total}</b>
                    </span>
                  )}
                </motion.div>
              )}

              {proposal?.approvals[actor] && <p className="guide-note waiting-support">{h.waitingSupport}</p>}

              {problem && !reconnecting && (
                <p role="alert" className="inline-error">
                  {problem}
                </p>
              )}

              <div className="waiting-actions">
                {proposal && proposal.by === actor && (
                  <button
                    type="button"
                    className="text-action text-action--subtle"
                    disabled={withdrawing || busy}
                    onClick={() => void handleWithdraw()}
                  >
                    {withdrawing ? (
                      <>
                        <LoaderCircle className="spin" size={14} />
                        {h.withdrawing}
                      </>
                    ) : (
                      h.withdrawProposal
                    )}
                  </button>
                )}
              </div>
            </motion.div>
          ) : /* 3. Dedicated Incoming Confirmation Screen (Online Room) */
          isIncomingScreen && proposal ? (
            <motion.div
              key={screenKey}
              className="guide-phase guide-phase--incoming"
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.34, ease }}
            >
              <span className="guide-kicker" role="status">
                {h.proposalFrom(participant(proposal.by))} · {row.topic}
              </span>

              <motion.div
                layoutId="proposal-wording"
                className="proposal-hero"
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
              >
                <h1
                  className="proposal-hero-value proposal-hero-value--incoming"
                  aria-live="polite"
                >
                  {proposal.value}
                </h1>
                {price && (
                  <span className="proposal-hero-math">
                    {price.formula} = <b>{price.total}</b>
                  </span>
                )}
                {draftCheck?.warning && (
                  <span className="clarify-advisory">{draftCheck.warning}</span>
                )}
              </motion.div>

              {problem && !reconnecting && (
                <p role="alert" className="inline-error">
                  {problem}
                </p>
              )}

              <div className="incoming-actions">
                <motion.button
                  type="button"
                  className="btn btn--primary btn--hero"
                  disabled={acceptingProposal || busy || reconnecting}
                  whileTap={{ scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 460, damping: 28 }}
                  onClick={() => void handleAcceptIncoming()}
                >
                  {acceptingProposal ? (
                    <>
                      <LoaderCircle className="spin" size={17} />
                      {h.accepting}
                    </>
                  ) : (
                    <>
                      <Check size={18} strokeWidth={2.4} />
                      {h.acceptProposal}
                    </>
                  )}
                </motion.button>
                <motion.button
                  type="button"
                  className="btn btn--ghost"
                  disabled={acceptingProposal || busy}
                  whileTap={{ scale: 0.98 }}
                  transition={{ type: "spring", stiffness: 460, damping: 28 }}
                  onClick={() => {
                    onCounteringChange(proposal.id);
                    setFeedback("");
                    setFacilitatorLine("");
                    window.setTimeout(() => inputRef.current?.focus(), 220);
                  }}
                >
                  {h.suggestChange}
                </motion.button>
              </div>

              <button
                type="button"
                className="text-action text-action--subtle"
                onClick={p.onDetails}
              >
                {t.details}
              </button>
            </motion.div>
          ) : (
            /* 4. Active Discussion / Local Confirmation / Counteroffer / In-Person */
            <motion.div
              key={screenKey}
              layout="position"
              className="guide-phase"
              initial={{ opacity: 0, y: 11 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -9 }}
              transition={{ duration: 0.21, ease }}
            >
              <div className="guide-kicker" role="status">
                {p.demo && <>{tx.demoModeBadge} · </>}
                {thinking || rec.state === "loading" ? (
                  g.thinking
                ) : recording ? (
                  t.listening
                ) : busy || sendingProposal ? (
                  g.saving
                ) : speaking ? (
                  g.speaking
                ) : isLocalConfirm ? (
                  <>
                    {row.topic} · {h.draftKicker}
                  </>
                ) : isCountering ? (
                  <>
                    {row.topic} · {h.counterKicker}
                  </>
                ) : (
                  <>
                    {row.topic}
                    {pending > 0 ? " · " + g.openCount(pending) : ""}
                  </>
                )}
              </div>

              {p.notice && (
                <motion.span
                  className="resolved-note"
                  role="status"
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.22, ease }}
                >
                  <Check size={15} />
                  {p.notice}
                </motion.span>
              )}

              {/* Subtle counteroffer anchor showing what is being revised */}
              {isCountering && proposal && (
                <motion.div
                  layoutId="proposal-wording"
                  className="counter-context"
                  transition={{ type: "spring", stiffness: 320, damping: 32 }}
                >
                  <small>{h.counterContext(participant(proposal.by))}</small>
                  <span>“{proposal.value}”</span>
                </motion.div>
              )}

              <h1
                className="guide-title"
                aria-live="polite"
                lang={translation || !isDynamicQuestion ? language : "en"}
              >
                {translation || question}
              </h1>

              {!proposal &&
                !isLocalConfirm &&
                !isCountering &&
                !row.value &&
                row.status !== "aligned" &&
                row.explanation && (
                  <p className="guide-note">{row.explanation}</p>
                )}

              {/* Local confirmation preview BEFORE sending to remote participant */}
              {isLocalConfirm ? (
                <div className="proposal">
                  <motion.div
                    layoutId="proposal-wording"
                    className="proposal-hero"
                    transition={{ type: "spring", stiffness: 320, damping: 32 }}
                  >
                    <strong dir="auto" className="proposal-hero-value">
                      {activeDraft.value}
                    </strong>
                    {price && (
                      <span className="proposal-hero-math">
                        {price.formula} = <b>{price.total}</b>
                      </span>
                    )}
                    {draftCheck?.warning && (
                      <span className="clarify-advisory">
                        {draftCheck.warning}
                      </span>
                    )}
                  </motion.div>
                  <div className="guide-tools">
                    <motion.button
                      type="button"
                      className="btn btn--primary"
                      disabled={busy || sendingProposal || reconnecting}
                      whileTap={{ scale: 0.97 }}
                      transition={{
                        type: "spring",
                        stiffness: 460,
                        damping: 28,
                      }}
                      onClick={() => void handleConfirmSend()}
                    >
                      {sendingProposal ? (
                        <>
                          <LoaderCircle className="spin" size={16} />
                          {h.sendingProposal}
                        </>
                      ) : (
                        <>
                          <Send size={15} />
                          {isOnline
                            ? h.sendTo(participant(other))
                            : g.propose}
                        </>
                      )}
                    </motion.button>
                    <button
                      type="button"
                      className="text-action"
                      disabled={busy || sendingProposal}
                      onClick={() => {
                        onLocalDraftChange(null);
                        setFacilitatorLine("");
                        inputRef.current?.focus();
                      }}
                    >
                      {h.cancelDraft}
                    </button>
                  </div>
                </div>
              ) : !isOnline && proposal ? (
                /* In-person shared-device turn-taking proposal card (preserved!) */
                <motion.div layout="position" className="proposal">
                  <small className="sr-only">
                    {participant(proposal.by)} · {g.proposedWording}
                  </small>
                  <motion.strong layoutId="proposal-wording">
                    {proposal.value}
                  </motion.strong>
                  {price && (
                    <span>
                      {price.formula} = <b>{price.total}</b>
                    </span>
                  )}
                  {draftCheck?.warning && (
                    <span className="clarify-advisory">
                      {draftCheck.warning}
                    </span>
                  )}
                  {!proposal.approvals[actor] && (
                    <div className="guide-tools approval-turn">
                      <AnimatePresence initial={false} mode="wait">
                        <motion.button
                          type="button"
                          className="btn btn--primary"
                          key={actor}
                          data-participant={actor}
                          initial={
                            reduceMotion
                              ? false
                              : { x: 52, opacity: 0, filter: "blur(5px)" }
                          }
                          animate={{ x: 0, opacity: 1, filter: "blur(0px)" }}
                          exit={
                            reduceMotion
                              ? { opacity: 0 }
                              : { x: -44, opacity: 0, filter: "blur(5px)" }
                          }
                          transition={{
                            duration: reduceMotion ? 0 : 0.19,
                            ease,
                          }}
                          disabled={disabled || thinking || handoffLock}
                          onClick={() => void decide({ action: "approve" })}
                        >
                          <Check size={17} />
                          {participant(actor)} · {g.iAgreeShort}
                        </motion.button>
                      </AnimatePresence>
                    </div>
                  )}
                  {proposal.approvals[other] && (
                    <small role="status">
                      {p.demo && language === "en"
                        ? participant(other) +
                          " agreed. Now take " +
                          participant(actor) +
                          "’s turn."
                        : g.agreedPromptLocal(
                            participant(other),
                            participant(actor),
                          )}
                    </small>
                  )}
                  <div className="guide-tools">
                    <button
                      className="text-action"
                      type="button"
                      onClick={p.onDetails}
                    >
                      {t.details}
                    </button>
                    <button
                      type="button"
                      className="text-action"
                      disabled={disabled}
                      onClick={() => void decide({ action: "dismiss" })}
                    >
                      {g.dismiss}
                    </button>
                  </div>
                </motion.div>
              ) : row.value && !isCountering ? (
                <p className="guide-note">{row.value}</p>
              ) : !isCountering ? (
                /* Compact A/B comparison statements — clickable to draft immediately */
                <div className="alternatives" role="group" aria-label={g.propose}>
                  {(["a", "b"] as const).map((side) => {
                    const text = row[side];
                    const formatted =
                      text.replace(/\bINR\s*([\d,]+(?:\.\d+)?)/gi, (_, v) =>
                        formatMoney(Number(v.replaceAll(",", ""))),
                      ) || t.notStated;
                    return (
                      <button
                        key={side}
                        type="button"
                        className={"option-card option-" + side}
                        title={text.trim() ? g.propose : undefined}
                        disabled={!text.trim() || disabled || thinking}
                        onClick={() => pickSideWording(formatted)}
                      >
                        <small>{participant(side)}{text.trim() && <ArrowUpRight aria-hidden="true" size={15} />}</small>
                        <strong>{formatted}</strong>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              {/* Lightweight inline disclosure for full source statements when countering */}
              {isCountering && (row.a || row.b) && (
                <div className="disclosure-wrap">
                  <button
                    type="button"
                    className="text-action text-action--subtle disclosure-toggle"
                    aria-expanded={showOriginals}
                    onClick={() => setShowOriginals((v) => !v)}
                  >
                    {showOriginals
                      ? h.hideOriginalStatements
                      : h.showOriginalStatements}
                    <ChevronDown
                      size={14}
                      className={showOriginals ? "is-flipped" : ""}
                    />
                  </button>
                  <AnimatePresence initial={false}>
                    {showOriginals && (
                      <motion.div
                        className="disclosure-body"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.22, ease }}
                      >
                        <div className="alternatives">
                          {(["a", "b"] as const).map((side) => (
                            <div key={side} className={"option-" + side}>
                              <small>{participant(side)}</small>
                              <strong>{row[side] || t.notStated}</strong>
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {!isOnline && !p.demo && !proposal && !isLocalConfirm && (
                <button
                  type="button"
                  className="text-action speaker-turn"
                  disabled={disabled || thinking}
                  onClick={() => {
                    interrupt();
                    setReply("");
                    setSource("");
                    p.setSpeaker(speaker === "a" ? "b" : "a");
                  }}
                >
                  {g.turnSwitch(participant(speaker))}
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>

      {/* Canonical voice/text composer — collapses smoothly away during waiting/incoming/resolved */}
      <AnimatePresence initial={false}>
        {!hideComposer && (
          <motion.div
            key="composer-region"
            className="guide-composer-region"
            initial={{ opacity: 0, height: 0, y: 6 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: 6 }}
            transition={{ duration: 0.26, ease }}
          >
            <div className="guide-composer-inner">
            <form
              className="reply"
              onSubmit={(e) => {
                e.preventDefault();
                void send(reply);
              }}
            >
              {!p.inCall && (
                <button
                  type="button"
                  className="voice-toggle"
                  aria-label={
                    recording ? g.stopRecordingLabel : g.recordLabel
                  }
                  aria-pressed={recording}
                  disabled={busy || (unavailable && !recording)}
                  onClick={() => {
                    interrupt();
                    void rec.toggle();
                  }}
                >
                  {recording ? <Square size={17} /> : <Mic size={21} />}
                </button>
              )}
              <input
                ref={inputRef}
                id="mediator-reply"
                aria-label={g.replyLabel}
                placeholder={
                  recording
                    ? t.listening + "…"
                    : rec.state === "loading"
                      ? t.transcribing
                      : isLocalConfirm
                        ? h.draftAdjustPlaceholder
                        : isCountering
                          ? h.counterPlaceholder
                          : proposal
                            ? g.answerProposal
                            : g.answer
                }
                maxLength={2000}
                value={reply}
                onKeyDown={(e) => { if (e.key === "Enter" && e.nativeEvent.isComposing) e.preventDefault(); }}
                disabled={disabled}
                onChange={(e) => {
                  interrupt();
                  rec.setError("");
                  p.onClearError?.();
                  setReply(e.target.value);
                }}
              />
              {thinking ? (
                <button
                  key="stop"
                  aria-label={g.interruptLabel}
                  type="button"
                  onClick={interrupt}
                >
                  <X size={20} />
                </button>
              ) : (
                <button
                  key="send"
                  aria-label={g.sendLabel}
                  disabled={!reply.trim() || disabled}
                  type="submit"
                >
                  <ArrowUp size={21} />
                </button>
              )}
            </form>

            {source &&
              !isLocalConfirm &&
              !proposal?.approvals.a &&
              !proposal?.approvals.b && (
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    interrupt();
                    setReply(source);
                    inputRef.current?.focus();
                  }}
                >
                  {g.editLastResponse}
                </button>
              )}

            {problem && (
              <p role="alert" className="inline-error">
                {problem}
                {reply.trim() && reply.trim().length <= 400 && !disabled && !thinking && (
                  <button type="button" className="text-action" onClick={() => { pickSideWording(reply); setReply(""); }}>
                    {g.propose} · {g.reviewExactWords}
                  </button>
                )}
                {problem.toLowerCase().includes("microphone") && (
                  <span> · {h.speakOrTypeHint}</span>
                )}
              </p>
            )}

            {/* Minimal contextual tool row — NO redundant Edit modal */}
            <div className="guide-tools">
              <button
                type="button"
                className="text-action"
                disabled={disabled}
                onClick={() => void listen()}
              >
                <Volume2 size={16} />
                {speaking ? g.stop : t.listen}
              </button>

              {language !== "en" && !translation && (
                <button
                  type="button"
                  className="text-action"
                  disabled={translating || busy}
                  onClick={() => void translateCurrentQuestion()}
                >
                  <Languages size={15} />
                  {tx.translateQuestion}
                </button>
              )}

              <button
                type="button"
                className="text-action"
                disabled={disabled}
                onClick={p.onDetails}
              >
                {t.details}
              </button>

              {isCountering && proposal && (
                <button
                  type="button"
                  className="text-action"
                  disabled={busy}
                  onClick={() => {
                    onLocalDraftChange(null);
                    onCounteringChange(null);
                    setFacilitatorLine("");
                  }}
                >
                  {h.backToProposal}
                </button>
              )}

              {!proposal && !isLocalConfirm && (
                <button
                  type="button"
                  className="text-action"
                  disabled={disabled}
                  onClick={() => {
                    interrupt();
                    p.onAll();
                  }}
                >
                  {t.allTerms}
                </button>
              )}

              {p.onTalk && !isLocalConfirm && pending > 0 && (
                <button
                  type="button"
                  className="text-action"
                  disabled={disabled}
                  onClick={() => {
                    interrupt();
                    p.onTalk?.();
                  }}
                >
                  <Phone size={15} />
                  {t.talkMediator}
                </button>
              )}

              {!proposal && !isLocalConfirm && row.value && (
                <button type="button" className="text-action" onClick={p.onNext}>
                  {pending ? g.nextIssue : t.reviewAgreement}
                </button>
              )}
            </div>

            {p.onDemo && (
              <button
                type="button"
                className="text-action snapshot-link"
                onClick={() => {
                  interrupt();
                  p.onDemo?.();
                }}
              >
                {tx.snapshotBadge} · {g.moreExamples}
              </button>
            )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Read-only translation/audio summary sheet */}
      <Sheet
        open={reading}
        onClose={() => setReading(false)}
        title={t.allTerms}
        closeLabel={t.close}
        wide
      >
        <ReadoutPanel
          text={summary(
            rows.map((r) => ({ ...r, value: r.value || g.openLabel })),
          )}
          initial={language}
          siteLanguage={language}
        />
      </Sheet>
    </div>
  );
}
