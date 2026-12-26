"use client";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Check,
  ChevronDown,
  ChevronUp,
  Phone,
  PhoneOff,
  X,
  ArrowUpRight,
} from "lucide-react";
import type { ConversationAgent } from "../generated/voice";
import { post } from "../controls";
import { issues, type Row } from "../../lib/summary";
import type { Language } from "../../lib/languages";
import type { UIStrings } from "../../lib/ui";
import { guideUI } from "../../lib/guide-ui";
import { dialogUI } from "../../lib/dialog-ui";

type Draft = { row: Row; value: string };
export function MediatorPanel({
  rows,
  current,
  configured,
  recording,
  siteLanguage = "en",
  t,
  compact,
  onDock,
  onActive,
  onSelect,
  onApply,
}: {
  rows: Row[];
  current?: number;
  configured: boolean;
  recording: boolean;
  siteLanguage?: Language;
  t: UIStrings;
  compact: boolean;
  onDock: (mode: "closed" | "compact" | "expanded") => void;
  onActive: (active: boolean) => void;
  onSelect: (index: number) => void;
  onApply: (index: number, value: string) => void;
}) {
  const g = guideUI[siteLanguage];
  const d = dialogUI[siteLanguage];
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const element=dialog.current;
    if(!element)return;
    if(element.open)element.close();
    if(compact)element.show();else element.showModal();
    title.current?.focus({preventScroll:true});
    return ()=>element.close();
  },[compact]);
  const call = useRef<ConversationAgent | null>(null);
  const generation = useRef(0);
  const [phase, setPhase] = useState<
    "ready" | "connecting" | "connected" | "error" | "ended"
  >("ready");
  const [lines, setLines] = useState<{ user: boolean; text: string }[]>([]);
  const [turn, setTurn] = useState<{ speech: string; rows: Row[] }>();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [checking, setChecking] = useState<"pending" | "error" | "ready">(
    "ready",
  );
  const latest = useRef(rows);
  const log = useRef<HTMLDivElement>(null);
  const panelScroll = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLButtonElement>(null);
  const [elapsed, setElapsed] = useState(0);
  const active = phase === "connected" || phase === "connecting";
  useEffect(() => {
    if (drafts.length && panelScroll.current) panelScroll.current.scrollTop = 0;
  }, [drafts, compact]);
  useEffect(() => {
    latest.current = rows;
  }, [rows]);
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
        const res = await post("mediation", { speech, open }, ctrl.signal);
        const {
          suggestions,
        }: { suggestions: { id: number; value: string }[] } = await res.json();
        if (ctrl.signal.aborted) return;
        // A row object changes on every edit, so stale suggestions cannot
        // overwrite manual edits or move to a different issue after deletion.
        const next = suggestions.map(({ id, value }) => ({
          row: snapshot[id],
          value,
        }));
        setDrafts((old) => [
          ...next,
          ...old.filter(
            (d) =>
              snapshot.includes(d.row) && !next.some((n) => n.row === d.row),
          ),
        ]);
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

  function end() {
    generation.current++;
    const agent = call.current;
    call.current = null;
    if (agent) void agent.stop().catch(() => {});
  }

  useEffect(() => () => end(), []);

  async function connect() {
    const version = ++generation.current;
    setLines([]);
    setElapsed(0);
    setTurn(undefined);
    setDrafts([]);
    setChecking("ready");
    onActive(true);
    setPhase("connecting");
    try {
      const { ConversationAgent, BrowserAudioInterface, InteractionType } =
        await import("../generated/voice.js");
      if (version !== generation.current) return;
      let speech = "";
      let lastTurn = 0;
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
          agent_variables: { unresolved_issues: issues(rows) },
        },
        audioInterface: new BrowserAudioInterface(),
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
        endCallback: async () => {
          if (generation.current === version) {
            call.current = null;
            generation.current++;
            onActive(false);
            setPhase("ended");
          }
        },
      });
      call.current = agent;
      await agent.start();
      if (version !== generation.current) {
        await agent.stop();
        return;
      }
      if (!(await agent.waitForConnect(12))) throw new Error();
      if (version === generation.current && call.current === agent) {
        setPhase("connected");
        if (window.matchMedia("(max-width: 959px)").matches) onDock("compact");
      }
    } catch {
      if (version === generation.current) {
        end();
        onActive(false);
        setPhase("error");
      }
    }
  }

  const list = rows.flatMap((row, index) =>
    row.status !== "aligned" || !row.value.trim() ? [{ row, index }] : [],
  );
  const remaining = list.filter(({ row }) => !row.value.trim()).length;
  const pending = drafts.filter(
    (d) => rows.includes(d.row) && !d.row.value.trim(),
  );
  const time = [Math.floor(elapsed / 60), elapsed % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  const status =
    phase === "connecting"
      ? d.medConnecting
      : phase === "connected"
        ? d.medMicLive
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
          <Phone size={16} /> {phase === "error" ? t.retry : d.medStartCall}
        </>
      )}
    </button>
  );
  return (
    <dialog ref={dialog} onCancel={e=>{e.preventDefault();onDock(active?"compact":"closed")}}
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
            <AudioLines size={21} />
          </span>
          <span className="med-heading">
            <strong>
              {compact && pending.length ? pending[0].row.topic : t.aiMediator}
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
            <p role="alert">{d.medErrorBody}</p>
          ) : phase === "connecting" ? (
            <p>{d.medConnectingBody}</p>
          ) : phase === "connected" ? (
            <p>{d.medConnectedBody}</p>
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
                    {d.medGuide3Before} <strong>{t.apply}</strong>{" "}
                    {d.medGuide3After}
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
                    <div>
                      <button
                        type="button"
                        className="text-action"
                        onClick={() =>
                          setDrafts((old) => old.filter((x) => x !== dItem))
                        }
                      >
                        {d.medDismiss}
                      </button>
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
            {list.map(({ row, index }) => {
              const done = !!row.value.trim();
              return (
                <button
                  type="button"
                  key={index}
                  className={"med-issue" + (done ? " is-done" : "")}
                  aria-current={index === current ? "step" : undefined}
                  onClick={() => onSelect(index)}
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
                    <strong>{line.user ? d.medYouSpeaker : t.aiMediator}</strong>{" "}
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
