"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Volume2 } from "lucide-react";
import { LanguagePicker, message, post } from "../controls";
import type { Language } from "../../lib/languages";

export function ReadoutPanel({
  text,
  initial,
  title,
  compact = false,
}: {
  text: string;
  initial: Language;
  title?: string;
  compact?: boolean;
}) {
  const [language, setLanguage] = useState<Language>(initial);
  const [translated, setTranslated] = useState("");
  const [error, setError] = useState("");
  const [playing, setPlaying] = useState(false);
  const [audio, setAudio] = useState<string[]>([]);
  const urlsRef = useRef<string[]>([]);
  const playbackRef = useRef<AbortController | null>(null);

  useEffect(() => {
    setLanguage(initial);
  }, [initial]);

  const output = language === "en" ? text : translated;

  useEffect(() => {
    const controller = new AbortController();
    setTranslated("");
    setError("");
    setAudio([]);
    setPlaying(false);
    if (language !== "en") {
      post("translate", { text, language }, controller.signal)
        .then((r) => r.json())
        .then((r) => {
          if (!controller.signal.aborted) setTranslated(r.text);
        })
        .catch((e) => {
          if (!controller.signal.aborted) setError(message(e));
        });
    }
    return () => {
      controller.abort();
      playbackRef.current?.abort();
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    };
  }, [language, text]);

  const play = async () => {
    const ctrl = new AbortController();
    playbackRef.current = ctrl;
    for (const url of urlsRef.current) URL.revokeObjectURL(url);
    urlsRef.current = [];
    setError("");
    setPlaying(true);
    try {
      const segments =
        output.match(/[\s\S]{1,2300}(?:\s|$)|[\s\S]{1,2300}/gu) || [];
      for (const segment of segments) {
        const blob = await (
          await post("speak", { text: segment, language }, ctrl.signal)
        ).blob();
        if (ctrl.signal.aborted) return;
        urlsRef.current.push(URL.createObjectURL(blob));
      }
      setAudio([...urlsRef.current]);
    } catch (e) {
      if (!ctrl.signal.aborted) setError(message(e));
    } finally {
      if (!ctrl.signal.aborted) setPlaying(false);
    }
  };

  return (
    <div className={compact ? "readout readout--compact" : "readout"}>
      <div className="readout-head">
        {title && <span className="readout-title">{title}</span>}
        <LanguagePicker
          language={language}
          change={setLanguage}
          label={title ? `${title} language` : "Read in language"}
          compact
        />
      </div>
      <p className="readout-text" lang={language}>
        {output || (!error ? "Translating…" : "")}
      </p>
      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
      {audio.length ? (
        <div className="readout-audio">
          {audio.map((url, i) => (
            <audio key={url} src={url} controls autoPlay={i === 0} />
          ))}
        </div>
      ) : (
        <button
          type="button"
          className="btn btn--chip"
          disabled={playing || !output}
          onClick={play}
        >
          {playing ? (
            <LoaderCircle className="spin" size={15} strokeWidth={1.8} />
          ) : (
            <Volume2 size={15} strokeWidth={1.8} />
          )}
          {playing ? "Generating audio…" : "Listen"}
        </button>
      )}
    </div>
  );
}
