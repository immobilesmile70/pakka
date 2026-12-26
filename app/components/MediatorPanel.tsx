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
import type { UIStrings } from "../../lib/ui";

type Draft = { row: Row; value: string };
export function MediatorPanel({
  rows,
  current,
  configured,
  recording,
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
  t: UIStrings;
  compact: boolean;
  onDock: (mode: "closed" | "compact" | "expanded") => void;
  onActive: (active: boolean) => void;
  onSelect: (index: number) => void;
  onApply: (index: number, value: string) => void;
}) {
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
      ? "Connecting…"
      : phase === "connected"
        ? "Mic live"
        : phase === "ended"
          ? "Call ended"
          : phase === "error"
            ? "Connection failed"
            : "Voice call";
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
          {phase === "connecting" ? t.cancel : "End call"}
        </>
      ) : (
        <>
          <Phone size={16} /> {phase === "error" ? "Retry" : "Start call"}
        </>
      )}
    </button>
  );
  return (
    <aside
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
          aria-label={compact ? "Expand mediator" : "Minimize mediator"}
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
                  <b> · Review draft</b>
                ) : (
                  <span> · {remaining} open</span>
                ))}
            </span>
          </span>
          {compact ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
        {compact && active && action}
        {!active && (
          <button
            type="button"
            aria-label="Close mediator"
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
            <p>Voice calls are unavailable. You can still edit each issue.</p>
          ) : phase === "error" ? (
            <p role="alert">
              Couldn’t connect. Allow microphone access and check your
              connection, then retry.
            </p>
          ) : phase === "connecting" ? (
            <p>
              Allow microphone access when prompted. Wait for the greeting
              before speaking.
            </p>
          ) : phase === "connected" ? (
            <p>
              Take turns speaking. Say the topic and what you both agreed to.
              Review each draft before applying it.
            </p>
          ) : phase === "ended" ? (
            <p>
              Your microphone is off. Review any drafts or finish editing the
              terms together.
            </p>
          ) : (
            <div className="med-guide">
              <h2>Talk it through together</h2>
              <ol>
                <li>
                  <span>Start the call and allow microphone access.</span>
                </li>
                <li>
                  <span>
                    Take turns explaining your side. Try “Where do we disagree?”
                  </span>
                </li>
                <li>
                  <span>
                    Say “We both agree on…” with the topic and value. Check the
                    draft and tap <strong>{t.apply}</strong>.
                  </span>
                </li>
              </ol>
            </div>
          )}
          {pending.length > 0 && (
            <div className="med-drafts" aria-live="polite">
              {pending.map((d) => {
                const i = rows.indexOf(d.row);
                return (
                  <div className="med-draft" key={i}>
                    <small>Spoken draft · {d.row.topic}</small>
                    <strong>{d.value}</strong>
                    <div>
                      <button
                        type="button"
                        className="text-action"
                        onClick={() =>
                          setDrafts((old) => old.filter((x) => x !== d))
                        }
                      >
                        Dismiss
                      </button>
                      <button
                        type="button"
                        className="btn btn--primary"
                        onClick={() => {
                          onApply(i, d.value);
                          setDrafts((old) => old.filter((x) => x !== d));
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
            <strong>Issues</strong>
            <span aria-live="polite">
              {remaining ? remaining + " open" : "All resolved"}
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
                <strong>Transcript</strong>
              </div>
              <div
                className="mediator-log"
                role="log"
                aria-label="Call transcript"
                ref={log}
                tabIndex={0}
              >
                {lines.map((line, i) => (
                  <p key={i} data-speaker={line.user ? "user" : "bot"}>
                    <strong>{line.user ? "You" : t.aiMediator}</strong>{" "}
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
              "Checking for decisions…"
            ) : checking === "error" ? (
              "Draft unavailable. Enter the wording manually."
            ) : pending.length ? (
              <button
                type="button"
                className="text-action"
                onClick={(e) =>
                  e.currentTarget
                    .closest("aside")
                    ?.querySelector(".med-draft")
                    ?.scrollIntoView({ block: "nearest" })
                }
              >
                Review spoken draft
              </button>
            ) : active ? (
              "Keep editing during the call. Only you can apply changes."
            ) : recording ? (
              "Finish dictating before calling."
            ) : !remaining ? (
              "Review the wording together before confirming."
            ) : (
              "Sarvam receives your mic audio and open issues. Speech is checked for drafts."
            )}
          </span>
          {(active || remaining > 0) && action}
        </div>
      </div>
    </aside>
  );
}
