"use client";
import { guideUI } from "../../lib/guide-ui";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  Check,
  Mic,
  Phone,
  PencilLine,
  Square,
  Volume2,
  X,
} from "lucide-react";
import type { Language } from "../../lib/languages";
import { UI } from "../../lib/ui";
import type { Role } from "../../lib/rooms";
import {
  calculate,
  nextIssue,
  type Proposal,
  type Decision,
} from "../../lib/resolution";
import {
  checkResolutionDraft,
  parseMoney,
  formatMoney,
} from "../../lib/analysis";
import { summary, type Row } from "../../lib/summary";
import { useRecorderCore } from "./VoiceCapture";
import { Presence } from "./Presence";
import { ClarifyStage } from "./ClarifyStage";
import { Sheet } from "./Sheet";
import { ReadoutPanel } from "./ReadoutPanel";
import { message, post } from "../controls";
import { EXTRA_UI } from "../../lib/ui-extra";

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
  onDecision: (
    command: Decision,
    role: Role,
    source?: string,
  ) => Promise<{ ok: boolean; action?: string }>;
  onSelect: (index: number) => void;
  onAll: () => void;
  onDetails: () => void;
  onTalk?: () => void;
  onNext: () => void;
  onDemo?: () => void;
  snapshotDate?: string;
  busy: boolean;
  error: string;
  notice: string;
};

export function Guide(p: Props) {
  const { rows, index, version, language, proposal, room, busy } = p;
  const t = UI[language],
    g = guideUI[language],
    row = rows[index];
  const [reply, setReply] = useState("");
  const [editor, setEditor] = useState(false);
  const [reading, setReading] = useState(false);
  const [draft, setDraft] = useState(proposal?.value ?? row.value);
  const [source, setSource] = useState(p.transcript ?? "");
  const [feedback, setFeedback] = useState("");
  const [translation, setTranslation] = useState("");
  const [thinking, setThinking] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [handoff, setHandoff] = useState(false);
  useEffect(() => {
    if (!handoff) return;
    const timer = setTimeout(() => setHandoff(false), 800);
    return () => clearTimeout(timer);
  }, [handoff]);
  const ctrl = useRef<AbortController | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  const speaker = room?.role ?? p.speaker;
  const actor =
    room?.role ??
    (proposal?.approvals.a
      ? "b"
      : proposal?.approvals.b
        ? "a"
        : (proposal?.by ?? speaker));
  const other = actor === "a" ? "b" : "a";
  const participant = (r: Role) =>
    r === "a" ? t.participantA : t.participantB;
  const waiting = !!proposal?.approvals[actor];
  const price = proposal && calculate(proposal.value);
  const check =
    proposal &&
    checkResolutionDraft(
      row.topic,
      proposal.value,
      rows.filter((_, i) => i !== index),
    );
  const a = parseMoney(row.a),
    b = parseMoney(row.b);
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
  const isDynamicQuestion = !proposal && !row.value && !gstQuestion && !!row.question;
  const question = proposal
    ? waiting
      ? g.waitingAgree(participant(other))
      : price
        ? g.gstTotalConfirm(price.total)
        : g.isWordingRight
    : row.value
      ? g.changeAbout(row.topic)
      : gstQuestion ||
        row.question ||
        g.agreedOnFor(row.topic);
  const spokenText = (q: string) =>
    q +
    (proposal
      ? "\n" + proposal.value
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
    setFeedback("");
  }
  useEffect(
    () => () => {
      ctrl.current?.abort();
      silence();
    },
    [],
  );
  useEffect(() => {
    setTranslation("");
    if (language === "en" || !isDynamicQuestion) return;
    const abort = new AbortController();
    post("translate", { text: question, language }, abort.signal)
      .then((r) => r.json())
      .then((data) => {
        if (!abort.signal.aborted && typeof data.text === "string")
          setTranslation(data.text.trim());
      })
      .catch(() => {
        if (!abort.signal.aborted)
          setFeedback(g.translationUnavailable);
      });
    return () => abort.abort();
  }, [language, isDynamicQuestion, question, g.translationUnavailable]);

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
          {
            text: spokenText(displayQ),
            language: speakLang,
          },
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
      setEditor(false);
      setReply("");
      if (outcome.action === "await_other") setHandoff(true);
    }
    return outcome;
  }
  function edit() {
    interrupt();
    setEditor(true);
  }
  async function send(text: string) {
    interrupt();
    if (!text.trim() || busy) return;
    setReply(text);
    setThinking(true);
    const request = (ctrl.current = new AbortController());
    try {
      const response = await fetch("/api/mediation/guide", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(room ? { Authorization: "Bearer " + room.token } : {}),
        },
        body: JSON.stringify({
          stage: "resolve",
          text,
          index,
          language,
          version,
          ...(room
            ? { room: room.id }
            : {
                terms: rows.map(({ topic, a, b, value }) => ({
                  topic,
                  a,
                  b,
                  value,
                })),
                draft: proposal?.value,
              }),
        }),
        signal: request.signal,
      });
      const action = await response.json();
      if (request.signal.aborted) return;
      if (!response.ok || !action.ok)
        throw new Error(action.error || g.tryAgain);
      if (action.version !== version || !rows[action.index])
        throw new Error(g.reviewCurrentTerm);
      if (
        proposal &&
        (["revisit", "next", "review"].includes(action.action) ||
          (action.action === "propose" && action.index !== index))
      ) {
        setFeedback(g.agreeOrDismissFirst);
        return;
      }
      const result = await dispatch();
      if (result.ok) setReply("");

      async function dispatch(): Promise<{ ok: boolean; action?: string }> {
        switch (action.action) {
          case "propose":
            return await decide(
              { action: "update", index: action.index, value: action.value },
              actor,
              text,
            );
          case "edit":
            edit();
            break;
          case "close":
            setEditor(false);
            break;
          case "repeat":
            void listen();
            break;
          case "revisit":
            p.onSelect(action.index);
            break;
          case "next":
          case "review":
            if (next !== undefined && next === index) {
              setFeedback(g.needsWordingBoth);
              return { ok: false, action: action.action };
            }
            p.onNext();
            break;
          case "summary":
            setReading(true);
            break;
          default:
            setFeedback(
              proposal ? g.useApproveOrChange : g.exactWordingPrompt,
            );
            return { ok: false, action: action.action };
        }
        return { ok: true, action: action.action };
      }
    } catch (e) {
      if (!request.signal.aborted) setFeedback(message(e));
    } finally {
      if (ctrl.current === request && !request.signal.aborted)
        setThinking(false);
    }
  }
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
  const recording = rec.state === "recording",
    unavailable = rec.state !== "ready";
  const problem = rec.error || feedback || p.error;
  const state = busy
    ? "applying"
    : recording
      ? "listening"
      : thinking || rec.state === "loading"
        ? "thinking"
        : speaking
          ? "speaking"
          : problem
            ? "error"
            : "waiting";
  const disabled = unavailable || busy;
  return (
    <div className="guide stage--clarify">
      <Presence state={state} amplitudeRef={p.amplitudeRef} />
      <div className="guide-kicker" role="status">
        {state === "thinking" ? (
          g.thinking
        ) : recording ? (
          t.listening
        ) : busy ? (
          g.saving
        ) : speaking ? (
          g.speaking
        ) : (
          <>
            {row.topic}
            {pending > 0 ? " · " + g.openCount(pending) : ""}
          </>
        )}
      </div>
      {p.notice && (
        <span className="resolved-note" role="status">
          <Check size={15} />
          {p.notice}
        </span>
      )}
      <h1
        className="guide-title"
        aria-live="polite"
        lang={translation || !isDynamicQuestion ? language : "en"}
      >
        {translation || question}
      </h1>
      {proposal ? (
        <div className="proposal">
          <small>
            {participant(proposal.by)} · {g.proposedWording}
          </small>
          <strong>{proposal.value}</strong>
          {price && (
            <span>
              {price.formula} = <b>{price.total}</b>
            </span>
          )}
          {check?.warning && (
            <span className="clarify-advisory">{check.warning}</span>
          )}
          {!waiting && (
            <div className="guide-tools">
              <button
                className="btn btn--primary"
                key={actor}
                disabled={disabled || thinking || handoff}
                onClick={() => void decide({ action: "approve" })}
              >
                <Check size={17} />
                {participant(actor)} · {g.iAgreeShort}
              </button>
            </div>
          )}
          {proposal.approvals[other] && (
            <small>
              {room
                ? g.agreedPromptRemote(participant(other))
                : g.agreedPromptLocal(participant(other), participant(actor))}
            </small>
          )}
          <button
            className="text-action"
            disabled={disabled}
            onClick={() => void decide({ action: "dismiss" })}
          >
            {g.dismiss}
          </button>
        </div>
      ) : row.value ? (
        <p className="guide-note">{row.value}</p>
      ) : (
        <div className="alternatives">
          {(["a", "b"] as const).map((side) => (
            <div key={side} className={"option-" + side}>
              <small>{participant(side)}</small>
              <strong>
                {row[side].replace(/\bINR\s*([\d,]+(?:\.\d+)?)/gi, (_, v) =>
                  formatMoney(Number(v.replaceAll(",", ""))),
                ) || t.notStated}
              </strong>
            </div>
          ))}
        </div>
      )}
      {room && !proposal && (
        <small className="guide-kicker">
          {participant(speaker)} · {g.turn}
        </small>
      )}
      {!room && !proposal && (
        <button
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
            aria-label={recording ? g.stopRecordingLabel : g.recordLabel}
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
          id="mediator-reply"
          aria-label={g.replyLabel}
          placeholder={
            recording
              ? t.listening + "…"
              : rec.state === "loading"
                ? t.transcribing
                : proposal
                  ? g.answerProposal
                  : g.answer
          }
          maxLength={2000}
          value={reply}
          disabled={disabled}
          onChange={(e) => {
            interrupt();
            rec.setError("");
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
      {source && !proposal?.approvals.a && !proposal?.approvals.b && (
        <button
          className="text-action"
          onClick={() => {
            interrupt();
            setReply(source);
            document.getElementById("mediator-reply")?.focus();
          }}
        >
          {g.editLastResponse}
        </button>
      )}
      {problem && (
        <p role="alert" className="inline-error">
          {problem}
        </p>
      )}
      <div className="guide-tools">
        <button
          className="text-action"
          disabled={disabled}
          onClick={() => void listen()}
        >
          <Volume2 size={16} />
          {speaking ? g.stop : t.listen}
        </button>
        <button className="text-action" disabled={disabled} onClick={edit}>
          <PencilLine size={15} />
          {t.edit}
        </button>
        {!proposal && (
          <button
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
        {p.onTalk && !proposal && pending > 0 && (
          <button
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
        {!proposal && row.value && (
          <button className="text-action" onClick={p.onNext}>
            {pending ? g.nextIssue : t.reviewAgreement}
          </button>
        )}
      </div>
      {p.onDemo && (
        <button
          className="text-action snapshot-link"
          onClick={() => {
            interrupt();
            p.onDemo?.();
          }}
        >
          {EXTRA_UI[language].snapshotBadge} · {g.moreExamples}
        </button>
      )}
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
      <Sheet
        open={editor}
        onClose={() => {
          p.onRecording(false);
          setEditor(false);
        }}
        title={t.edit}
        closeLabel={t.close}
        wide
      >
        <ClarifyStage
          rows={rows.map((r, i) => (i === index ? { ...r, value: draft } : r))}
          queue={[index]}
          cursor={0}
          flags={[]}
          reviewed
          dictateLanguage={p.dictateLanguage}
          siteLanguage={language}
          configured={!!p.onTalk}
          t={t}
          tx={EXTRA_UI[language]}
          onDictateLanguageChange={p.changeLanguage}
          onEditRow={(_, value) => setDraft(value)}
          onAcknowledgeFlags={() => {}}
          onPrev={() => {}}
          onNext={() =>
            void decide({ action: "update", index, value: draft }, actor)
          }
          onBackToReveal={() => {
            setEditor(false);
            p.onRecording(false);
            p.onDetails();
          }}
          inCall={p.inCall}
          onRecordingChange={p.onRecording}
          amplitudeRef={p.amplitudeRef}
          manual
          busy={busy}
        />
        {p.error && (
          <p className="inline-error" role="alert">
            {p.error}
          </p>
        )}
      </Sheet>
    </div>
  );
}
