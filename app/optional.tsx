"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, ExternalLink, Phone, PhoneOff, Upload } from "lucide-react";
import type { ConversationAgent } from "./generated/voice";
import { LanguagePicker } from "./controls";
import { useJob } from "./jobs";
import type { Language } from "../lib/languages";

export function DubPanel({
  defaultSource = "en",
  defaultTarget = "hi",
}: {
  defaultSource?: Language;
  defaultTarget?: Language;
}) {
  const [source, setSource] = useState<Language>(defaultSource);
  const [target, setTarget] = useState<Language>(
    defaultSource === defaultTarget ? (defaultSource === "en" ? "hi" : "en") : defaultTarget,
  );
  const [permission, setPermission] = useState(false);
  const [file, setFile] = useState<File>();
  const { start, result, indicator, busy, clear } = useJob("dub");

  function submit() {
    if (!permission || !file || busy || source === target) return;
    const data = new FormData();
    data.set("file", file);
    data.set("source", source);
    data.set("target", target);
    data.set("permission", "yes");
    void start(data);
  }

  return (
    <div className="dub-panel">
      <p className="sheet-copy">
        Create a separate translated audio copy for the other person using a
        single-speaker recording (1s minimum). Uses a preset voice with voice
        cloning disabled. It does not change your agreement text.
      </p>

      <fieldset className="plain-fieldset" disabled={busy}>
        <div className="dub-langs">
          <div className="dub-lang-field">
            <span className="field-label">From</span>
            <LanguagePicker
              label="Recording language"
              language={source}
              change={(v) => {
                setSource(v);
                clear();
              }}
            />
          </div>
          <div className="dub-lang-field">
            <span className="field-label">To</span>
            <LanguagePicker
              label="Output language"
              language={target}
              change={(v) => {
                setTarget(v);
                clear();
              }}
            />
          </div>
        </div>

        <label className="file-label">
          <Upload size={18} strokeWidth={1.7} />
          <span>{file ? file.name : "Choose WAV, MP3, or M4A (max 4 MB)"}</span>
          <input
            aria-label="Recording for dubbing"
            type="file"
            accept=".mp3,.wav,.m4a"
            onChange={(e) => {
              setFile(e.target.files?.[0]);
              setPermission(false);
              clear();
            }}
          />
        </label>

        <label className="check-row">
          <input
            type="checkbox"
            checked={permission}
            onChange={(e) => setPermission(e.target.checked)}
          />
          <span>
            I have the speaker’s permission to upload this single-speaker
            recording to Sarvam and translate it.
          </span>
        </label>

        {source === target && (
          <p className="inline-error" role="alert">
            Choose two different languages.
          </p>
        )}

        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={!permission || !file || source === target || !!result?.url}
            onClick={submit}
          >
            <AudioLines size={16} strokeWidth={1.8} />
            Translate recording
          </button>
        </div>
      </fieldset>

      {indicator}

      {result?.url && (
        <div className="dub-output">
          <audio src={result.url} controls />
          <a
            className="text-action"
            referrerPolicy="no-referrer"
            href={result.url}
            target="_blank"
            rel="noreferrer"
          >
            Open translated audio
            <ExternalLink size={14} strokeWidth={1.8} />
          </a>
        </div>
      )}
    </div>
  );
}

export function MediatorPanel({
  issues,
  configured,
}: {
  issues: string;
  configured: boolean;
}) {
  const call = useRef<ConversationAgent | null>(null);
  const generation = useRef(0);
  const [phase, setPhase] = useState<
    "ready" | "connecting" | "connected" | "error"
  >("ready");
  const [lines, setLines] = useState<string[]>([]);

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
    setPhase("connecting");
    try {
      const { ConversationAgent, BrowserAudioInterface, InteractionType } =
        await import("./generated/voice.js");
      if (version !== generation.current) return;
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
          agent_variables: { unresolved_issues: issues },
        },
        audioInterface: new BrowserAudioInterface(),
        transcriptCallback: async (msg) => {
          if (generation.current === version)
            setLines((prev) => [
              ...prev.slice(-5),
              msg.role + " · " + msg.content,
            ]);
        },
        endCallback: async () => {
          if (generation.current === version) {
            call.current = null;
            setPhase("ready");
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
      if (version === generation.current && call.current === agent)
        setPhase("connected");
    } catch {
      if (version === generation.current) {
        end();
        setPhase("error");
      }
    }
  }

  const active = phase === "connected" || phase === "connecting";

  return (
    <div className="mediator-panel">
      <p className="sheet-copy">
        Talk through the unresolved points aloud with an AI mediator. Only the
        open issues are shared with the agent, and the call never edits or
        confirms terms on its own.
      </p>

      <div className="mediator-status" role="status">
        {!configured
          ? "Voice agent setup is pending on this server. You can still resolve every difference directly below."
          : phase === "connecting"
            ? "Connecting…"
            : phase === "connected"
              ? "In call with the AI mediator."
              : phase === "error"
                ? "Could not connect. Check microphone permission and try again."
                : "Starting a call shares your microphone and unresolved terms with the Sarvam agent."}
      </div>

      <div className="sheet-actions">
        <button
          type="button"
          className={active ? "btn btn--danger" : "btn btn--primary"}
          disabled={!configured}
          onClick={() => {
            if (active) {
              end();
              setPhase("ready");
            } else void connect();
          }}
        >
          {active ? (
            <>
              <PhoneOff size={16} strokeWidth={1.8} />
              End call
            </>
          ) : (
            <>
              <Phone size={16} strokeWidth={1.8} />
              Talk to Mediator
            </>
          )}
        </button>
      </div>

      {lines.length > 0 && (
        <div className="mediator-log">
          {lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </div>
      )}
    </div>
  );
}
