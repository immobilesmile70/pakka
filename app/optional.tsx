"use client";

import { useState } from "react";
import { AudioLines, ExternalLink, Upload } from "lucide-react";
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
