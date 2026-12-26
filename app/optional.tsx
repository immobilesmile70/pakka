"use client";

import { useState } from "react";
import { AudioLines, ExternalLink, Upload } from "lucide-react";
import { LanguagePicker } from "./controls";
import { useJob } from "./jobs";
import type { Language } from "../lib/languages";
import { UI } from "../lib/ui";
import { dialogUI } from "../lib/dialog-ui";

export function DubPanel({
  siteLanguage = "en",
  defaultSource = "en",
  defaultTarget = "hi",
}: {
  siteLanguage?: Language;
  defaultSource?: Language;
  defaultTarget?: Language;
}) {
  const t = UI[siteLanguage];
  const d = dialogUI[siteLanguage];
  const [source, setSource] = useState<Language>(defaultSource);
  const [target, setTarget] = useState<Language>(
    defaultSource === defaultTarget ? (defaultSource === "en" ? "hi" : "en") : defaultTarget,
  );
  const [permission, setPermission] = useState(false);
  const [file, setFile] = useState<File>();
  const { start, result, indicator, busy, clear } = useJob("dub", siteLanguage);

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
      <p className="sheet-copy">{d.dubCopy}</p>

      <fieldset className="plain-fieldset" disabled={busy}>
        <div className="dub-langs">
          <div className="dub-lang-field">
            <span className="field-label">{d.fromLabel}</span>
            <LanguagePicker
              label={d.recordingLanguage}
              language={source}
              change={(v) => {
                setSource(v);
                clear();
              }}
            />
          </div>
          <div className="dub-lang-field">
            <span className="field-label">{d.toLabel}</span>
            <LanguagePicker
              label={d.outputLanguage}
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
          <span>{file ? file.name : d.chooseAudioDub}</span>
          <input
            aria-label={d.dubFileLabel}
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
          <span>{d.dubPermission}</span>
        </label>

        {source === target && (
          <p className="inline-error" role="alert">
            {d.diffLanguagesError}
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
            {t.translateRecording}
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
            {d.openTranslatedAudio}
            <ExternalLink size={14} strokeWidth={1.8} />
          </a>
        </div>
      )}
    </div>
  );
}
