"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Volume2,
  Mic,
  Check,
  ChevronDown,
  ChevronUp,
  Phone,
  PhoneOff,
  Send,
  X,
  ArrowUpRight,
} from "lucide-react";
import type { ConversationAgent } from "../generated/voice";
import { post } from "../controls";
import type { Row } from "../../lib/summary";
import type { Language } from "../../lib/languages";
import type { UIStrings } from "../../lib/ui";
import { guideUI } from "../../lib/guide-ui";
import { dialogUI } from "../../lib/dialog-ui";
import { handoffUI } from "../../lib/handoff-ui";
import {
  buildVoiceAgentVariables,
  type MediatorContext,
} from "../../lib/mediation-state";

type Draft = { row: Row; index: number; value: string; source: string };

export function MediatorPanel({
  rows,
  current,
  configured,
  recording,
  siteLanguage = "en",
  t,
  compact,
  mode = "in_person",
  context,
  onDock,
  onActive,
  onSelect,
  onApply,
  onDraft,
  onSendProposal,
  onSwitchToText,
}: {
  rows: Row[];
  current?: number;
  configured: boolean;
  recording: boolean;
  siteLanguage?: Language;
  t: UIStrings;
  compact: boolean;
  mode?: "online_room" | "in_person";
  context: MediatorContext;
  onDock: (mode: "closed" | "compact" | "expanded") => void;
  onActive: (active: boolean) => void;
  onSelect: (index: number) => void;
  onApply: (index: number, value: string) => void;
  onDraft?: (index: number, value: string, source?: string) => void;
  onSendProposal?: (
    index: number,
    value: string,
    source?: string,
  ) => Promise<{ ok: boolean; action?: string }>;
  onSwitchToText?: () => void;
}) {
  const g = guideUI[siteLanguage];
  const d = dialogUI[siteLanguage];
  const h = handoffUI[siteLanguage];
  const isOnline = mode === "online_room";
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (element.open) element.close();
    if (compact) element.show();
    else element.showModal();
    title.current?.focus({ preventScroll: true });
    return () => element.close();
  }, [compact]);

  const call = useRef<ConversationAgent | null>(null);
  const audioRef = useRef<{ stop: () => Promise<void> } | null>(null);
  const generation = useRef(0);

  const [callState, setCallState] = useState("idle");
  const [phase, setPhase] = useState<
    "ready" | "connecting" | "connected" | "error" | "disconnected" | "ended"
  >("ready");
  const [errorReason, setErrorReason] = useState<
    "none" | "mic_denied" | "generic"
  >("none");
  const [sendingDraft, setSendingDraft] = useState(false);
  const [lines, setLines] = useState<{ user: boolean; text: string }[]>([]);
  const [turn, setTurn] = useState<{ speech: string; rows: Row[] }>();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [checking, setChecking] = useState<"pending" | "error" | "ready">(
    "ready",
  );
  const latest = useRef(rows);
  const latestOnDraft = useRef(onDraft);
  const log = useRef<HTMLDivElement>(null);
  const panelScroll = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLButtonElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const active = phase === "connected" || phase === "connecting";

  useEffect(() => {
    latest.current = rows;
  }, [rows]);
  useEffect(() => {
    latestOnDraft.current = onDraft;
  }, [onDraft]);
  useEffect(() => {
    if (drafts.length && panelScroll.current) panelScroll.current.scrollTop = 0;
  }, [drafts, compact]);
  useEffect(() => {
    title.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [lines, compact]);
  useEffect(() => {
    if (phase !== "connected") return;
    const started = Date.now();
    const timer = setInterval(
      () => setElapsed(Math.floor((Date.now() - started) / 1000)),
      1000,
    );
    return () => clearInterval(timer);
  }, [phase]);

  const end = useCallback(() => {
    generation.current++;
    const agent = call.current;
    const audio = audioRef.current;
    call.current = null;
    audioRef.current = null;
    if (audio) {
      void audio.stop().catch(() => {});
    }
    if (agent) {
      void agent.stop().catch(() => {});
    }
  }, []);

  useEffect(() => () => end(), [end]);

  // Never leave a live mediator session running while awaiting a remote participant or decision.
  useEffect(() => {
    if (!isOnline) return;
    if (
      context.mediationState === "awaiting_remote_confirmation" ||
      context.mediationState === "sending_proposal" ||
      context.mediationState === "incoming_proposal" ||
      context.mediationState === "accepting_proposal" ||
      context.mediationState === "resolved"
    ) {
      end();
      onActive(false);
      onDock("closed");
    }
  }, [isOnline, context.mediationState, end, onActive, onDock]);

  useEffect(() => {
    if (!turn) return;
    const { speech, rows: snapshot } = turn;
    const open = snapshot.flatMap(({ topic, a, b, value }, id) =>
      value.trim() ? [] : [{ id, topic, a, b }],
    );
    if (!open.length || speech.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setChecking("pending");
      try {
        // Only verified, verbatim participant speech can populate a draft.
        const res = await post("mediation", { speech, open }, ctrl.signal);
        const {
          suggestions,
        }: { suggestions: { id: number; value: string }[] } = await res.json();
        if (ctrl.signal.aborted) return;
        if (latest.current !== snapshot) {
          setChecking("ready");
          return;
        }
        // A row object changes on every edit, so stale suggestions cannot
        // overwrite manual edits or move to a different issue after deletion.
        const next = suggestions.map(({ id, value }) => ({
          row: snapshot[id],
          index: id,
          value,
          source: speech,
        }));
        setDrafts((old) => [
          ...next,
          ...old.filter(
            (item) =>
              snapshot.includes(item.row) &&
              !next.some((n) => n.row === item.row),
          ),
        ]);
        // Surface the extracted wording directly on the main screen so it is
        // never buried inside a minimized/hidden mediator modal.
        if (next.length > 0) {
          latestOnDraft.current?.(next[0].index, next[0].value, next[0].source);
        }
        setChecking("ready");
      } catch {
        if (!ctrl.signal.aborted) setChecking("error");
      }
    }, 850);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [turn]);

  async function handleSendOnlineDraft(dItem: Draft) {
    if (!onSendProposal || sendingDraft) return;
    const idx = latest.current.indexOf(dItem.row);
    if (idx < 0 || latest.current[idx].value) return;
    setSendingDraft(true);
    try {
      const outcome = await onSendProposal(idx, dItem.value, dItem.source);
      if (outcome.ok) {
        setDrafts((old) => old.filter((x) => x !== dItem));
        // Cleanly end the voice session and release microphone upon server ACK.
        end();
        onActive(false);
        setPhase("ended");
        onDock("closed");
      }
    } finally {
      setSendingDraft(false);
    }
  }

  async function connect() {
    const version = ++generation.current;
    setLines([]);
    setElapsed(0);
    setTurn(undefined);
    setDrafts([]);
    setChecking("ready");
    setErrorReason("none");
    onActive(true);
    setPhase("connecting");
    setCallState("idle");
    const failed = (err: unknown) => {
      if (version === generation.current) {
        const errName = (err as { name?: string })?.name ?? "";
        const errMsg = (err as { message?: string })?.message ?? "";
        const denied =
          errName === "NotAllowedError" ||
          errName === "PermissionDeniedError" ||
          /permission|denied|notallowed/i.test(errMsg);
        end();
        onActive(false);
        setErrorReason(denied ? "mic_denied" : "generic");
        setPhase("error");
        onDock("expanded");
      }
    };
    let micReady = false,
      socketReady = false;
    const connected = () => {
      if (!micReady || !socketReady || version !== generation.current) return;
      setPhase("connected");
      if (window.matchMedia("(max-width: 959px)").matches) onDock("compact");
    };
    try {
      const { ConversationAgent, BrowserAudioInterface, InteractionType } =
        await import("../generated/voice.js");
      if (version !== generation.current) return;
      let speech = "";
      let lastTurn = 0;
      const audioInterface = new BrowserAudioInterface();
      // Guarantee microphone tracks are stopped even if end() fires while start() is pending.
      const origStart = audioInterface.start.bind(audioInterface);
      audioInterface.start = async (cb) => {
        try {
          await origStart(cb);
          micReady = true;
          connected();
        } catch (err) {
          // The SDK starts audio in a detached WebSocket handler. Let it finish setup
          // before stopping its queues and reporting the error to the participant.
          window.setTimeout(() => failed(err), 0);
        } finally {
          if (version !== generation.current)
            await audioInterface.stop().catch(() => {});
        }
      };
      audioRef.current = audioInterface;
      const disconnected = () => {
        if (generation.current !== version) return;
        end();
        onActive(false);
        setPhase("disconnected");
        onDock("expanded");
      };
      const agent = new ConversationAgent({
        apiKey: "",
        baseUrl: "/api/voice/",
        customHeaders: { "X-Pakka-Voice": "call" },
        config: {
          org_id: "pakka",
          workspace_id: "shared",
          app_id: "mediator",
          interaction_type: InteractionType.CALL,
          user_identifier_type: "custom",
          user_identifier: crypto.randomUUID(),
          input_sample_rate: 16000,
          output_sample_rate: 16000,
          agent_variables: buildVoiceAgentVariables(rows, context),
        },
        audioInterface,
        stateCallback: (state) => {
          if (version === generation.current) setCallState(state);
        },
        // A voice event cannot send, approve or modify room state.
        transcriptCallback: async (msg) => {
          if (generation.current !== version) return;
          const text = msg.content.trim();
          if (!text) return;
          const user = msg.role === "user";
          setLines((prev) => [...prev.slice(-39), { user, text }]);
          // Speech recognition can split the decision and its amount.
          // Never include the bot or join separate exchanges.
          if (!user) {
            speech = "";
            return;
          }
          const now = Date.now();
          speech =
            speech && now - lastTurn < 6000 && !text.startsWith(speech)
              ? speech + " " + text
              : text;
          lastTurn = now;
          setChecking("ready");
          setTurn({ speech, rows: latest.current });
        },
        endCallback: async () => disconnected(),
      });
      call.current = agent;
      await agent.start();
      if (version !== generation.current) {
        await agent.stop();
        return;
      }
      // A transport close can resolve waitForDisconnect without firing the SDK end callback.
      void agent.waitForDisconnect().then(disconnected, disconnected);
      if (!(await agent.waitForConnect(12))) throw new Error("timeout");
      socketReady = true;
      connected();
    } catch (err) {
      failed(err);
    }
  }

  const list = rows.flatMap((row, idx) =>
    row.status !== "aligned" || !row.value.trim() ? [{ row, index: idx }] : [],
  );
  const remaining = list.filter(({ row }) => !row.value.trim()).length;
  const pending = drafts.filter(
    (item) => rows.includes(item.row) && !item.row.value.trim(),
  );
  const time = [Math.floor(elapsed / 60), elapsed % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const status =
    phase === "connecting"
      ? d.medConnecting
      : phase === "connected"
        ? d.medMicLive
        : phase === "disconnected"
          ? h.voiceDisconnected
          : phase === "ended"
            ? d.medCallEnded
            : phase === "error"
              ? d.medConnectionFailed
              : d.medVoiceCall;

  function hangUp() {
    end();
    onActive(false);
    setPhase("ended");
  }

  const action = (
    <button
      type="button"
      className={active ? "btn btn--danger" : "btn btn--primary"}
      disabled={!active && (!configured || !remaining || recording)}
      onClick={active ? hangUp : connect}
    >
      {active ? (
        <>
          <PhoneOff size={16} />{" "}
          {phase === "connecting" ? t.cancel : d.medEndCall}
        </>
      ) : (
        <>
          <Phone size={16} />{" "}
          {phase === "error" || phase === "disconnected"
            ? t.retry
            : d.medStartCall}
        </>
      )}
    </button>
  );

  const otherLabel =
    context.otherParticipant === "Participant B"
      ? t.participantB
      : t.participantA;

  return (
    <dialog
      ref={dialog}
      onCancel={(e) => {
        e.preventDefault();
        onDock(active ? "compact" : "closed");
      }}
      aria-label={t.aiMediator}
      className={
        "mediator-panel no-print" +
        (compact ? " is-compact" : "") +
        (active ? " is-live" : "")
      }
    >
      <div className="med-head">
        <button
          type="button"
          className="med-toggle"
          ref={title}
          aria-expanded={!compact}
          aria-controls="med-body"
          aria-label={compact ? d.medExpand : d.medMinimize}
          onClick={() => onDock(compact ? "expanded" : "compact")}
        >
          <span className="med-icon">
            {phase === "connected" && callState === "speaking" ? (
              <Volume2 size={21} />
            ) : phase === "connected" && callState === "listening" ? (
              <Mic size={21} />
            ) : (
              <AudioLines size={21} />
            )}
          </span>
          <span className="med-heading">
            <strong>
              {compact && pending.length
                ? pending[0].row.topic
                : phase === "connected" && callState === "listening"
                  ? t.listening
                  : t.aiMediator}
            </strong>
            <span className="med-state">
              <span role="status">{status}</span>
              {phase === "connected" && <span> · {time}</span>}
              {compact &&
                (pending.length ? (
                  <b> · {d.medReviewDraft}</b>
                ) : (
                  <span> · {g.openCount(remaining)}</span>
                ))}
            </span>
          </span>
          {compact ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {compact && active && action}
        {!active && (
          <button
            type="button"
            aria-label={d.medClose}
            className="icon-btn"
            onClick={() => onDock("closed")}
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div id="med-body" hidden={compact}>
        <div className="med-scroll" ref={panelScroll}>
          {!configured ? (
            <p>{d.medUnavailableBody}</p>
          ) : phase === "error" ? (
            <div className="med-recovery" role="alert">
              <p>
                {errorReason === "mic_denied"
                  ? h.voiceMicDenied
                  : d.medErrorBody}
              </p>
              {onSwitchToText && (
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    end();
                    onActive(false);
                    onDock("closed");
                    onSwitchToText();
                  }}
                >
                  {h.useTextInstead}
                </button>
              )}
            </div>
          ) : phase === "disconnected" ? (
            <div className="med-recovery" role="alert">
              <p>{h.voiceDisconnected}</p>
              {onSwitchToText && (
                <button
                  type="button"
                  className="text-action"
                  onClick={() => {
                    end();
                    onActive(false);
                    onDock("closed");
                    onSwitchToText();
                  }}
                >
                  {h.useTextInstead}
                </button>
              )}
            </div>
          ) : phase === "connecting" ? (
            <p>{d.medConnectingBody}</p>
          ) : phase === "connected" ? (
            <p>
              {isOnline ? h.voiceDraftSendNote(otherLabel) : d.medConnectedBody}
            </p>
          ) : phase === "ended" ? (
            <p>{d.medEndedBody}</p>
          ) : (
            <div className="med-guide">
              <h2>{d.medGuideTitle}</h2>
              <ol>
                <li>
                  <span>{d.medGuide1}</span>
                </li>
                <li>
                  <span>{d.medGuide2}</span>
                </li>
                <li>
                  <span>
                    {isOnline ? (
                      h.draftPrompt(otherLabel)
                    ) : (
                      <>
                        {d.medGuide3Before} <strong>{t.apply}</strong>{" "}
                        {d.medGuide3After}
                      </>
                    )}
                  </span>
                </li>
              </ol>
            </div>
          )}

          {pending.length > 0 && (
            <div className="med-drafts" aria-live="polite">
              {pending.map((dItem) => {
                const i = rows.indexOf(dItem.row);
                return (
                  <div className="med-draft" key={i}>
                    <small>
                      {d.medSpokenDraft} · {dItem.row.topic}
                    </small>
                    <strong>{dItem.value}</strong>
                    {isOnline && (
                      <small className="med-draft-note">
                        {h.draftPrompt(otherLabel)}
                      </small>
                    )}
                    <div>
                      <button
                        type="button"
                        className="text-action"
                        disabled={sendingDraft}
                        onClick={() =>
                          setDrafts((old) => old.filter((x) => x !== dItem))
                        }
                      >
                        {d.medDismiss}
                      </button>
                      {isOnline && onSendProposal ? (
                        <button
                          type="button"
                          className="btn btn--primary"
                          disabled={sendingDraft}
                          onClick={() => void handleSendOnlineDraft(dItem)}
                        >
                          <Send size={14} />
                          {sendingDraft
                            ? h.sendingProposal
                            : h.sendTo(otherLabel)}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="btn btn--primary"
                          onClick={() => {
                            onApply(i, dItem.value);
                            setDrafts((old) => old.filter((x) => x !== dItem));
                          }}
                        >
                          <Check size={15} />
                          {t.apply}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="med-section">
            <strong>{d.medIssues}</strong>
            <span aria-live="polite">
              {remaining ? g.openCount(remaining) : d.medAllResolved}
            </span>
          </div>
          <div className="med-list">
            {list.map(({ row, index: idx }) => {
              const done = !!row.value.trim();
              return (
                <button
                  type="button"
                  key={idx}
                  className={"med-issue" + (done ? " is-done" : "")}
                  aria-current={idx === current ? "step" : undefined}
                  onClick={() => onSelect(idx)}
                >
                  <span className="med-mark">
                    {done ? <Check size={14} /> : <span />}
                  </span>
                  <span>
                    <strong>{row.topic}</strong>
                    <small>
                      {done ? (
                        t.resolved + " · " + row.value
                      ) : (
                        <>
                          <b>A</b> {row.a || t.notStated} · <b>B</b>{" "}
                          {row.b || t.notStated}
                        </>
                      )}
                    </small>
                  </span>
                  <ArrowUpRight size={15} />
                </button>
              );
            })}
          </div>
          {lines.length > 0 && (
            <>
              <div className="med-section">
                <strong>{d.medTranscript}</strong>
              </div>
              <div
                className="mediator-log"
                role="log"
                aria-label={d.medCallTranscriptAria}
                ref={log}
                tabIndex={0}
              >
                {lines.map((line, i) => (
                  <p key={i} data-speaker={line.user ? "user" : "bot"}>
                    <strong>
                      {line.user ? d.medYouSpeaker : t.aiMediator}
                    </strong>{" "}
                    {line.text}
                  </p>
                ))}
              </div>
            </>
          )}
        </div>
        <div className="med-actions">
          <span role="status">
            {checking === "pending" ? (
              d.medCheckingDecisions
            ) : checking === "error" ? (
              d.medDraftUnavailable
            ) : pending.length ? (
              <button
                type="button"
                className="text-action"
                onClick={(e) =>
                  e.currentTarget
                    .closest("dialog")
                    ?.querySelector(".med-draft")
                    ?.scrollIntoView({ block: "nearest" })
                }
              >
                {d.medReviewSpokenDraft}
              </button>
            ) : active ? (
              d.medKeepEditing
            ) : recording ? (
              d.medFinishDictating
            ) : !remaining ? (
              d.medReviewBeforeConfirm
            ) : (
              d.medSarvamDisclosure
            )}
          </span>
          {(active || remaining > 0) && action}
        </div>
      </div>
    </dialog>
  );
}
