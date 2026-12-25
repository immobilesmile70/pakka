"use client";
import { useEffect, useRef, useState } from "react";
import {
  Mic,
  Square,
  LoaderCircle,
  Languages,
  Volume2,
  Paperclip,
  Check,
  X,
} from "lucide-react";
import { languages, languageIds, type Language } from "../lib/languages";

export async function post(path: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    ...(body instanceof FormData
      ? { body }
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
    signal,
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => ({}))).error ||
        "Request failed. Please retry.",
    );
  return response;
}
export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}
export function LanguagePicker({
  language,
  change,
  label,
}: {
  language: Language;
  change: (id: Language) => void;
  label: string;
}) {
  return (
    <label className="picker">
      <Languages size={17} />
      <select
        aria-label={label}
        value={language}
        onChange={(e) => change(e.target.value as Language)}
      >
        {languageIds.map((id) => (
          <option key={id} value={id}>
            {languages[id]}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Recorder({
  language,
  dictate = false,
  onText,
}: {
  language: Language;
  dictate?: boolean;
  onText: (text: string) => void;
}) {
  const [state, set] = useState<"ready" | "starting" | "recording" | "loading">(
    "ready",
  );
  const [error, fail] = useState("");
  const [draft, preview] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const live = useRef(true);
  const upload = useRef<HTMLInputElement>(null);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
      clearTimeout(timer.current);
      recorder.current?.stream.getTracks().forEach((t) => t.stop());
    };
  }, []);
  async function send(file: File) {
    set("loading");
    fail("");
    try {
      const body = new FormData();
      body.set("language", language);
      body.set("file", file);
      body.set("permission", "yes");
      body.set("mode", dictate ? "dictate" : "speech");
      const result = await (await post("recording", body)).json();
      if (dictate) {
        preview(result.text);
        if (result.degraded)
          fail("Dictate returned the raw transcript. Check it carefully.");
      } else onText(result.text);
    } catch (e) {
      fail(message(e));
    } finally {
      set("ready");
    }
  }
  function stop() {
    clearTimeout(timer.current);
    if (recorder.current?.state === "recording") recorder.current.stop();
    recorder.current?.stream.getTracks().forEach((t) => t.stop());
  }
  async function start() {
    if (state === "recording") {
      stop();
      return;
    }
    fail("");
    set("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!live.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream);
      } catch (e) {
        stream.getTracks().forEach((t) => t.stop());
        throw e;
      }
      recorder.current = rec;
      const audio: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) audio.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const type = rec.mimeType.split(";")[0];
        if (live.current)
          void send(
            new File(audio, "voice." + (type.split("/")[1] || "webm"), {
              type,
            }),
          );
      };
      rec.start();
      set("recording");
      timer.current = window.setTimeout(stop, dictate ? 28000 : 29000);
    } catch {
      stop();
      fail("Microphone unavailable. Allow microphone access or type instead.");
      set("ready");
    }
  }
  const pending = state === "starting" || state === "loading";
  return (
    <div className="actions">
      <button
        className={"quiet " + (state === "recording" ? "red" : "")}
        onClick={start}
        disabled={pending || !!draft}
      >
        {pending ? (
          <LoaderCircle className="spin" />
        ) : state === "recording" ? (
          <Square />
        ) : (
          <Mic />
        )}
        {pending
          ? "Please wait…"
          : state === "recording"
            ? "Stop recording"
            : dictate
              ? "Dictate correction"
              : "Record"}
      </button>
      {!dictate && (
        <>
          <input
            hidden
            ref={upload}
            type="file"
            accept="audio/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (
                file &&
                window.confirm(
                  "Do you have permission to send this recording to Sarvam for transcription?",
                )
              )
                void send(file);
              e.target.value = "";
            }}
          />
          <button
            className="quiet"
            disabled={state !== "ready"}
            onClick={() => upload.current?.click()}
          >
            <Paperclip />
            Audio file
          </button>
        </>
      )}
      {draft && (
        <div className="preview">
          <input
            aria-label="Spoken correction"
            value={draft}
            onChange={(e) => preview(e.target.value)}
          />
          <button
            onClick={() => {
              onText(draft);
              preview("");
              fail("");
            }}
          >
            <Check />
            Apply
          </button>
          <button
            aria-label="Cancel correction"
            onClick={() => {
              preview("");
              fail("");
            }}
          >
            <X />
          </button>
        </div>
      )}
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

export function Readout({
  text,
  initial,
  title,
}: {
  text: string;
  initial: Language;
  title: string;
}) {
  const [language, change] = useState(initial);
  const [translated, update] = useState("");
  const [error, fail] = useState("");
  const [playing, setPlaying] = useState(false);
  const [audio, save] = useState<string[]>([]);
  const urls = useRef<string[]>([]);
  const playback = useRef<AbortController | null>(null);
  const output = language === "en" ? text : translated;
  useEffect(() => {
    const controller = new AbortController();
    update("");
    fail("");
    save([]);
    setPlaying(false);
    if (language !== "en") {
      post("translate", { text, language }, controller.signal)
        .then((r) => r.json())
        .then((r) => {
          if (!controller.signal.aborted) update(r.text);
        })
        .catch((e) => {
          if (!controller.signal.aborted) fail(message(e));
        });
    }
    return () => {
      controller.abort();
      playback.current?.abort();
      urls.current.forEach((url) => URL.revokeObjectURL(url));
      urls.current = [];
    };
  }, [language, text]);
  const play = async () => {
    const ctrl = new AbortController();
    playback.current = ctrl;
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
    fail("");
    setPlaying(true);
    try {
      const segments =
        output.match(/[\s\S]{1,2300}(?:\s|$)|[\s\S]{1,2300}/gu) || [];
      for (const segment of segments) {
        const blob = await (
          await post("speak", { text: segment, language }, ctrl.signal)
        ).blob();
        if (ctrl.signal.aborted) return;
        urls.current.push(URL.createObjectURL(blob));
      }
      save([...urls.current]);
    } catch (e) {
      if (!ctrl.signal.aborted) fail(message(e));
    } finally {
      if (!ctrl.signal.aborted) setPlaying(false);
    }
  };
  return (
    <aside className="notice">
      <div className="row">
        <strong>{title}</strong>
        <LanguagePicker
          language={language}
          change={change}
          label="Read in language"
        />
      </div>
      <p lang={language}>{output || (!error ? "Translating…" : "")}</p>
      {error && <p role="alert">{error}</p>}
      {audio.length ? (
        audio.map((url, i) => (
          <audio key={url} src={url} controls autoPlay={i === 0} />
        ))
      ) : (
        <button disabled={playing || !output} onClick={play}>
          <Volume2 />
          {playing ? "Generating audio…" : "Listen"}
        </button>
      )}
    </aside>
  );
}
