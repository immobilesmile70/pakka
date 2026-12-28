"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowUp,
  Check,
  LoaderCircle,
  Mic,
  Paperclip,
  RotateCcw,
  Square,
  X,
} from "lucide-react";
import { message, post } from "../controls";
import { Sheet } from "./Sheet";
import type { Language } from "../../lib/languages";
import { UI, type UIStrings } from "../../lib/ui";
import { dialogUI } from "../../lib/dialog-ui";
import { guideUI } from "../../lib/guide-ui";

const BAR_COUNT = 24;

function formatTime(sec: number) {
  const s = Math.max(0, Math.floor(sec));
  return `0:${String(s).padStart(2, "0")}`;
}

export function useRecorderCore({
  language,
  siteLanguage,
  dictate,
  onText,
  onRecordingChange,
  amplitudeRef,
  barsRef,
  onPreview,
}: {
  language: Language;
  siteLanguage?: Language;
  dictate: boolean;
  onText: (text: string) => void;
  onRecordingChange?: (recording: boolean) => void;
  amplitudeRef?: React.RefObject<number>;
  barsRef?: React.RefObject<(HTMLSpanElement | null)[]>;
  onPreview?: (text: string) => void;
}) {
  const d = dialogUI[siteLanguage ?? language];
  const [state, setState] = useState<"ready" | "starting" | "recording" | "loading">("ready");
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);
  const tickRef = useRef<number | undefined>(undefined);
  const liveRef = useRef(true);
  const captureId = useRef(0);
  const transcription = useRef<AbortController | null>(null);
  const maxSeconds = dictate ? 28 : 29;

  function stopMeter() {
    if (meterRafRef.current) {
      cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = 0;
    }
    if (amplitudeRef) amplitudeRef.current = 0;
    barsRef?.current?.forEach((bar) => {
      if (bar) bar.style.transform = "scaleY(0.14)";
    });
    const ctx = audioCtxRef.current;
    audioCtxRef.current = null;
    if (ctx && ctx.state !== "closed") {
      void ctx.close().catch(() => {});
    }
  }

  function releaseStream() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  }

  function startMeter(stream: MediaStream) {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      const loop = () => {
        if (!liveRef.current || !audioCtxRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
        const rms = Math.sqrt(sum / data.length) / 255;
        const level = Math.min(1, rms * 2.4);
        if (amplitudeRef) amplitudeRef.current = reduced ? 0 : level;

        const bars = barsRef?.current;
        if (bars) {
          const half = (BAR_COUNT - 1) / 2;
          for (let i = 0; i < bars.length; i++) {
            const bar = bars[i];
            if (!bar) continue;
            const bin = Math.min(data.length - 1, Math.floor(Math.abs(i - half) * 1.65) + 1);
            const falloff = 1 - Math.abs(i - half) / (half + 3.5);
            const v = reduced ? 0.25 + level * 0.45 : Math.max(0.14, (data[bin] / 255) * falloff * 1.15 + level * 0.18);
            bar.style.transform = `scaleY(${Math.min(1, v).toFixed(3)})`;
          }
        }
        meterRafRef.current = requestAnimationFrame(loop);
      };
      meterRafRef.current = requestAnimationFrame(loop);
    } catch {
      // Metering is progressive enhancement; recording continues without it.
    }
  }

  useEffect(() => {
    liveRef.current = true;
    return () => {
      liveRef.current = false;
      captureId.current++;
      transcription.current?.abort();
      clearTimeout(timerRef.current);
      clearInterval(tickRef.current);
      stopMeter();
      releaseStream();
    };
  }, []);

  async function send(file: File) {
    const ctrl = (transcription.current = new AbortController());
    setState("loading");
    setError("");
    onRecordingChange?.(false);
    try {
      const body = new FormData();
      body.set("language", language);
      body.set("file", file);
      body.set("permission", "yes");
      body.set("mode", dictate ? "dictate" : "speech");
      const result = await (await post("recording", body, ctrl.signal)).json();
      if (!liveRef.current || ctrl.signal.aborted) return;
      if (dictate && onPreview) {
        onPreview(result.text);
        if (result.degraded) setError(d.dictateRawWarning);
      } else {
        onText(result.text);
      }
    } catch (e) {
      if (liveRef.current && !ctrl.signal.aborted) setError(message(e));
    } finally {
      if (liveRef.current && !ctrl.signal.aborted) setState("ready");
    }
  }

  function stop() {
    clearTimeout(timerRef.current);
    clearInterval(tickRef.current);
    stopMeter();
    onRecordingChange?.(false);
    const rec = recorderRef.current;
    recorderRef.current = null;
    if (rec && rec.state === "recording") {
      try {
        rec.stop();
      } catch {
        releaseStream();
      }
      // Always release mic tracks immediately on stop so browser clears mic-in-use icon right away.
      releaseStream();
    } else {
      releaseStream();
    }
  }

  function discard() {
    captureId.current++;
    transcription.current?.abort();
    stop();
    setState("ready");
    setError("");
  }

  async function toggle() {
    if (state === "recording") {
      stop();
      return;
    }
    setError("");
    setElapsed(0);
    const id = ++captureId.current;
    setState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!liveRef.current || id !== captureId.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      let rec: MediaRecorder;
      try {
        rec = new MediaRecorder(stream);
      } catch (e) {
        releaseStream();
        throw e;
      }
      recorderRef.current = rec;
      const audio: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size) audio.push(e.data);
      };
      rec.onstop = () => {
        if (!liveRef.current || id !== captureId.current) return;
        stopMeter();
        releaseStream();
        recorderRef.current = null;
        clearInterval(tickRef.current);
        if(liveRef.current) onRecordingChange?.(false);
        const type = (rec.mimeType || "audio/webm").split(";")[0];
        if (liveRef.current) {
          if (!audio.length) {
            setError(d.noAudioCaptured);
            setState("ready");
            return;
          }
          void send(
            new File(audio, "voice." + (type.split("/")[1] || "webm"), {
              type,
            }),
          );
        }
      };
      rec.start();
      setState("recording");
      onRecordingChange?.(true);
      startMeter(stream);
      const startedAt = Date.now();
      tickRef.current = window.setInterval(() => {
        setElapsed((Date.now() - startedAt) / 1000);
      }, 200);
      timerRef.current = window.setTimeout(stop, maxSeconds * 1000);
    } catch {
      if (!liveRef.current || id !== captureId.current) return;
      stop();
      setError(UI[siteLanguage ?? language].micDenied);
      setState("ready");
    }
  }

  return { state, error, setError, elapsed, maxSeconds, toggle, send, discard };
}

export function VoiceCapture({
  language,
  siteLanguage,
  side,
  t,
  onText,
  onRecordingChange,
  amplitudeRef,
  onOpenDocument,
  simple = false,
  composer,
}: {
  language: Language;
  siteLanguage?: Language;
  side: "a" | "b";
  t: UIStrings;
  onText: (text: string) => void;
  onRecordingChange: (recording: boolean) => void;
  amplitudeRef: React.RefObject<number>;
  onOpenDocument: () => void;
  simple?: boolean;
  composer?: {
    field: React.ReactNode;
    disabled: boolean;
    nextLabel: string;
    onNext: () => void;
  };
}) {
  const uiLang = siteLanguage ?? language;
  const d = dialogUI[uiLang];
  const g = guideUI[uiLang];
  const barsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const { state, error, setError, elapsed, maxSeconds, toggle, send } =
    useRecorderCore({
      language,
      siteLanguage: uiLang,
      dictate: false,
      onText,
      onRecordingChange,
      amplitudeRef,
      barsRef,
    });

  const isRecording = state === "recording";
  const isBusy = state === "starting" || state === "loading";

  return (
    <div className={`voice-stage voice-stage--${side}`}>
      <div className="mic-zone">
        <div className={composer ? "reply capture-pill" : "mic-stage-row"}>
          {!composer && (
            <div
              className="waveform waveform--side"
              aria-hidden="true"
              data-active={isRecording}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <span
                  key={i}
                  ref={(el) => {
                    barsRef.current[i] = el;
                  }}
                  className="wave-bar"
                />
              ))}
            </div>
          )}

          <motion.button
            type="button"
            className={
              composer
                ? "voice-toggle"
                : `mic-btn mic-btn--${side} ${isRecording ? "is-recording" : ""}`
            }
            aria-label={
              isRecording
                ? g.stopRecordingLabel
                : state === "loading"
                  ? d.transcribingRecording
                  : state === "starting"
                    ? d.startingMic
                    : g.recordLabel
            }
            aria-pressed={isRecording}
            disabled={isBusy}
            whileTap={isBusy ? undefined : { scale: 0.93 }}
            transition={{ type: "spring", stiffness: 520, damping: 28 }}
            onClick={toggle}
          >
            {isRecording && !composer && (
              <span className="mic-ring" aria-hidden="true" />
            )}
            {isBusy ? (
              <LoaderCircle className="spin" size={28} strokeWidth={1.75} />
            ) : isRecording ? (
              <Square size={22} fill="currentColor" strokeWidth={1.5} />
            ) : (
              <Mic size={composer ? 20 : 28} strokeWidth={1.75} />
            )}
          </motion.button>
          {composer && (
            <>
              {composer.field}
              <button
                type="button"
                aria-label={composer.nextLabel}
                title={composer.nextLabel}
                disabled={composer.disabled || state !== "ready"}
                onClick={composer.onNext}
              >
                <ArrowUp size={20} />
              </button>
            </>
          )}

          {!composer && (
            <div
              className="waveform waveform--side"
              aria-hidden="true"
              data-active={isRecording}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <span
                  key={i}
                  ref={(el) => {
                    barsRef.current[12 + i] = el;
                  }}
                  className="wave-bar"
                />
              ))}
            </div>
          )}
        </div>

        <div className="mic-caption" role="status" aria-live="polite">
          {state === "starting" && t.openingMic}
          {state === "recording" && (
            <span className="timer">
              {t.listening} · {formatTime(elapsed)} / {formatTime(maxSeconds)}
            </span>
          )}
          {state === "loading" && t.transcribing}
          {state === "ready" &&
            (composer && !composer.disabled
              ? composer.nextLabel
              : t.tapToSpeak)}
        </div>
      </div>

      {!simple && (
        <div className="capture-secondary">
          <input
            hidden
            ref={fileRef}
            type="file"
            accept="audio/webm,audio/mp4,audio/wav,audio/x-wav,audio/ogg,audio/mpeg,audio/aac,audio/flac,audio/x-m4a,.mp3,.wav,.m4a,.ogg,.webm,.flac,.aac"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) setPendingFile(file);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            className="text-action"
            disabled={state !== "ready"}
            onClick={() => fileRef.current?.click()}
          >
            <Paperclip size={15} strokeWidth={1.75} />
            {t.audioFile}
          </button>
          <span className="dot-sep" aria-hidden="true">
            ·
          </span>
          <button
            type="button"
            className="text-action"
            disabled={isRecording}
            onClick={onOpenDocument}
          >
            {t.document}
          </button>
        </div>
      )}
      <p className="capture-disclosure">{d.audioDisclosureShort}</p>

      {error && (
        <div className="inline-error" role="alert">
          <span>{error.startsWith("Microphone") ? t.micDenied : error}</span>
          <button
            type="button"
            className="text-action"
            onClick={() => {
              setError("");
              void toggle();
            }}
          >
            <RotateCcw size={14} strokeWidth={1.8} />
            {t.retry}
          </button>
        </div>
      )}

      <Sheet
        open={!!pendingFile}
        onClose={() => setPendingFile(null)}
        title={d.transcribeTitle}
        subtitle={pendingFile ? pendingFile.name : undefined}
        closeLabel={t.close}
      >
        <p className="sheet-copy">{d.transcribeCopy}</p>
        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => setPendingFile(null)}
          >
            {t.cancel}
          </button>
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => {
              const file = pendingFile;
              setPendingFile(null);
              if (file) void send(file);
            }}
          >
            {d.transcribeClip}
          </button>
        </div>
      </Sheet>
    </div>
  );
}

export function DictateControl({
  language,
  siteLanguage,
  t,
  onApply,
  onRecordingChange,
  amplitudeRef,
}: {
  language: Language;
  siteLanguage?: Language;
  t: UIStrings;
  onApply: (text: string) => void;
  onRecordingChange?: (recording: boolean) => void;
  amplitudeRef?: React.RefObject<number>;
}) {
  const uiLang = siteLanguage ?? language;
  const d = dialogUI[uiLang];
  const g = guideUI[uiLang];
  const [draft, setDraft] = useState("");
  const { state, error, setError, elapsed, maxSeconds, toggle } =
    useRecorderCore({
      language,
      siteLanguage: uiLang,
      dictate: true,
      onText: onApply,
      onRecordingChange,
      amplitudeRef,
      onPreview: setDraft,
    });

  const isRecording = state === "recording";
  const isBusy = state === "starting" || state === "loading";

  return (
    <div className="dictate-block">
      <div className="dictate-row">
        <button
          type="button"
          className={`btn btn--chip ${isRecording ? "is-recording" : ""}`}
          aria-label={isRecording ? g.stopRecordingLabel : undefined}
          disabled={isBusy || !!draft}
          onClick={toggle}
        >
          {isBusy ? (
            <LoaderCircle className="spin" size={15} strokeWidth={1.8} />
          ) : isRecording ? (
            <Square size={12} fill="currentColor" strokeWidth={1.5} />
          ) : (
            <Mic size={15} strokeWidth={1.8} />
          )}
          {state === "loading"
            ? t.transcribing
            : state === "starting"
              ? t.openingMic
              : isRecording
                ? `${t.listening} · ${formatTime(elapsed)}/${formatTime(maxSeconds)}`
                : t.dictateCorrection}
        </button>
      </div>

      {draft && (
        <div className="dictate-preview">
          <input
            aria-label={d.spokenCorrectionLabel}
            className="text-input"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <div className="dictate-preview-actions">
            <button
              type="button"
              className="btn btn--primary btn--sm"
              onClick={() => {
                onApply(draft);
                setDraft("");
                setError("");
              }}
            >
              <Check size={14} strokeWidth={2} />
              {t.apply}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-label={d.cancelCorrection}
              onClick={() => {
                setDraft("");
                setError("");
              }}
            >
              <X size={15} strokeWidth={1.8} />
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="inline-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
