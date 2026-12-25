"use client";
import { useEffect, useRef, useState } from "react";
import { AudioLines, Phone, PhoneOff } from "lucide-react";
import type { ConversationAgent } from "./generated/voice";
import { LanguagePicker } from "./controls";
import { useJob } from "./jobs";
import type { Language } from "../lib/languages";

export function Dub() {
  const [source, from] = useState<Language>("en");
  const [target, to] = useState<Language>("hi");
  const [permission, grant] = useState(false);
  const [file, select] = useState<File>();
  const { start, result, indicator, busy, clear } = useJob("dub");
  function submit() {
    if (!permission || !file || busy) return;
    const data = new FormData();
    data.set("file", file);
    data.set("source", source);
    data.set("target", target);
    data.set("permission", "yes");
    void start(data);
  }
  return (
    <details className="dub">
      <summary>
        <AudioLines />
        Translate My Recording
      </summary>
      <p>
        Make a translated audio copy for the other participant. Use a single
        speaker, at least one second long. Sarvam uses a preset voice with
        cloning off.
      </p>
      <fieldset disabled={busy}>
        <div className="actions">
          From{" "}
          <LanguagePicker
            label="Recording language"
            language={source}
            change={(v) => {
              from(v);
              clear();
            }}
          />{" "}
          to{" "}
          <LanguagePicker
            label="Output language"
            language={target}
            change={(v) => {
              to(v);
              clear();
            }}
          />
        </div>
        <div className="attachment">
          <input
            aria-label="Recording for dubbing"
            type="file"
            accept=".mp3,.wav,.m4a"
            onChange={(e) => {
              select(e.target.files?.[0]);
              grant(false);
              clear();
            }}
          />
          <small>WAV, MP3 or M4A up to 4 MB</small>
        </div>
        <label className="confirm">
          <input
            type="checkbox"
            checked={permission}
            onChange={(e) => grant(e.target.checked)}
          />
          I have the speaker’s permission to upload this single-speaker
          recording to Sarvam and translate it.
        </label>
        {source === target && (
          <p role="alert">Choose two different languages.</p>
        )}
        <button
          disabled={!permission || !file || source === target || !!result?.url}
          onClick={submit}
        >
          Translate recording
        </button>
      </fieldset>
      {indicator}
      {result?.url && (
        <>
          <audio src={result.url} controls />
          <a
            referrerPolicy="no-referrer"
            href={result.url}
            target="_blank"
            rel="noreferrer"
          >
            Open translated audio
          </a>
        </>
      )}
    </details>
  );
}

export function Mediator({
  issues,
  configured,
}: {
  issues: string;
  configured: boolean;
}) {
  const call = useRef<ConversationAgent | null>(null);
  const generation = useRef(0);
  const [phase, set] = useState<"ready" | "connecting" | "connected" | "error">(
    "ready",
  );
  const [lines, update] = useState<string[]>([]);
  function end() {
    generation.current++;
    const agent = call.current;
    call.current = null;
    if (agent) void agent.stop().catch(() => {});
  }
  useEffect(() => () => end(), []);
  async function connect() {
    const version = ++generation.current;
    update([]);
    set("connecting");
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
            update((prev) => [
              ...prev.slice(-5),
              msg.role + " · " + msg.content,
            ]);
        },
        endCallback: async () => {
          if (generation.current === version) {
            call.current = null;
            set("ready");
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
        set("connected");
    } catch {
      if (version === generation.current) {
        end();
        set("error");
      }
    }
  }
  const active = phase === "connected" || phase === "connecting";
  return (
    <div className="mediator">
      <button
        disabled={!configured}
        onClick={() => {
          if (active) {
            end();
            set("ready");
          } else void connect();
        }}
      >
        {active ? (
          <>
            <PhoneOff />
            End call
          </>
        ) : (
          <>
            <Phone />
            Talk to Mediator
          </>
        )}
      </button>
      <p role="status">
        {!configured
          ? "Voice agent setup pending. You can resolve the terms below."
          : phase === "connecting"
            ? "Connecting…"
            : phase === "connected"
              ? "In call with the AI mediator."
              : phase === "error"
                ? "Could not connect. Check microphone permission and try again."
                : "Starting a call shares your microphone and unresolved terms with the Sarvam agent."}
      </p>
      {lines.length > 0 && (
        <details>
          <summary>Recent transcript</summary>
          {lines.map((line, i) => (
            <p key={i}>{line}</p>
          ))}
        </details>
      )}
    </div>
  );
}
