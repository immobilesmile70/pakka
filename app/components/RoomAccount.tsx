"use client";
import { guideUI } from "../../lib/guide-ui";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, LockKeyhole, PencilLine, QrCode } from "lucide-react";
import type { Language } from "../../lib/languages";
import { UI } from "../../lib/ui";
import { message, post, LanguagePicker } from "../controls";
import { VoiceCapture } from "./VoiceCapture";
import { IdleHint } from "./IdleHint";
import { Presence } from "./Presence";
import { AnimatePresence, motion } from "motion/react";
import { ReadoutPanel } from "./ReadoutPanel";

export function RoomAccount({
  side,
  label,
  language,
  text,
  change,
  siteLanguage,
  recording,
  onRecording,
  amplitudeRef,
  onDocument,
  onInvite,
  onLock,
  busy,
  error,
}: {
  side: "a" | "b";
  label: string;
  language: Language;
  text: string;
  siteLanguage: Language;
  change: (fields: Partial<{ text: string; language: Language }>) => void;
  recording: boolean;
  onRecording: (v: boolean) => void;
  amplitudeRef: React.RefObject<number>;
  onDocument: () => void;
  onInvite?: () => void;
  onLock: () => void;
  busy: boolean;
  error: string;
}) {
  const t = UI[siteLanguage];
  const g = guideUI[siteLanguage];
  const sideLetter = side === "a" ? "A" : "B";
  const [read, setRead] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState<{
    source: string;
    language: Language;
    points: string[];
  } | null>(null);
  const [thinking, setThinking] = useState(false);
  const [failure, setFailure] = useState("");
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);
  const ready =
    preview && preview.source === text && preview.language === language;
  useEffect(() => {
    if (
      !ready &&
      !document.querySelector("dialog[open]") &&
      window.matchMedia("(pointer: fine)").matches
    )
      field.current?.focus({ preventScroll: true });
  }, [!!ready]);
  function interrupt() {
    request.current?.abort();
    setThinking(false);
    setFailure("");
    setPreview(null);
  }
  async function interpret() {
    interrupt();
    const ctrl = (request.current = new AbortController());
    setThinking(true);
    try {
      const res = await (
        await post(
          "mediation/guide",
          { stage: "account", text, language },
          AbortSignal.any([ctrl.signal, AbortSignal.timeout(60000)]),
        )
      ).json();
      if (!ctrl.signal.aborted)
        setPreview({ source: text, language, points: res.points });
    } catch (e) {
      if (!ctrl.signal.aborted) setFailure(message(e));
    } finally {
      if (!ctrl.signal.aborted) setThinking(false);
    }
  }
  const capture = (
    <VoiceCapture
      language={language}
      siteLanguage={siteLanguage}
      side={side}
      t={t}
      onText={(value) => {
        interrupt();
        change({ text: [text, value].filter(Boolean).join("\n") });
      }}
      onRecordingChange={(v) => {
        if (v) interrupt();
        onRecording(v);
      }}
      amplitudeRef={amplitudeRef}
      onOpenDocument={() => {
        interrupt();
        onDocument();
      }}
    />
  );
  const input = (
    <textarea
      ref={field}
      className="transcript-area"
      aria-label={g.submissionLabel(sideLetter)}
      maxLength={12000}
      placeholder={side === "a" ? t.placeholderA : t.placeholderB}
      value={text}
      lang={language}
      onChange={(e) => {
        interrupt();
        change({ text: e.target.value });
      }}
    />
  );
  return (
    <div className="guide account">
      {!recording && !thinking && !busy && !error && !failure && (
        <IdleHint
          step={ready ? "online-lock" : "online-account"}
          language={siteLanguage}
        >
          {siteLanguage === "en"
            ? ready
              ? "Check your exact words. Edit any mistakes before you lock them."
              : "Give your side in your own words, then choose Review my account for a private preview."
            : ready
              ? g.reviewExactWords + " · " + g.lock
              : t.placeholderA + " · " + g.review}
        </IdleHint>
      )}
      <Presence
        state={
          recording
            ? "listening"
            : thinking
              ? "thinking"
              : busy
                ? "applying"
                : "waiting"
        }
        amplitudeRef={amplitudeRef}
      />
      <div className="guide-kicker">
        {side === "a" ? t.participantA : t.participantB} · {label}
      </div>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.div
          className="guide-phase"
          key={ready ? "review" : "capture"}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.22 }}
        >
          <h1 className="guide-title" aria-live="polite">
            {ready ? g.understood : t.tellSideTitle}
          </h1>
          {ready ? (
            <>
              {preview.points.length > 0 && (
                <ul className="interpretation" lang={language}>
                  {preview.points.map((point, i) => (
                    <li key={i}>{point}</li>
                  ))}
                </ul>
              )}
              <details className="source" open={!preview.points.length}>
                <summary>{g.reviewExactWords}</summary>
                <p>{text}</p>
              </details>
              <p className="guide-note">{g.lockExplanation}</p>
              <button
                className="btn btn--primary"
                disabled={busy}
                onClick={onLock}
              >
                <LockKeyhole size={16} />
                {busy ? g.locking : g.lock}
              </button>
            </>
          ) : (
            <>
              <p className="guide-note">
                <LockKeyhole size={14} /> {g.privateHint}
              </p>
              {capture}
              <div className="account-input">
                <LanguagePicker
                  label={g.languageLabel(sideLetter)}
                  language={language}
                  change={(language) => {
                    interrupt();
                    change({ language });
                  }}
                />
                {input}
              </div>
              {thinking && (
                <span role="status" className="guide-note">
                  {g.thinking}
                </span>
              )}
              <button
                className="btn btn--primary"
                disabled={
                  !thinking &&
                  (recording || text.trim().length < 2 || text.length > 12000)
                }
                onClick={thinking ? interrupt : interpret}
              >
                {thinking ? g.cancelInterpretation : g.review}
                <ArrowRight size={16} />
              </button>
            </>
          )}
        </motion.div>
      </AnimatePresence>
      {(failure || error) && (
        <p className="inline-error" role="alert">
          {failure || error}
        </p>
      )}
      <div className="guide-tools">
        {failure && (
          <button
            className="text-action"
            onClick={() => {
              setFailure("");
              setPreview({ source: text, language, points: [] });
            }}
          >
            {g.reviewOriginalOnly}
          </button>
        )}
        {!busy && ready && (
          <button
            className="text-action"
            disabled={recording}
            onClick={interrupt}
          >
            <PencilLine size={15} />
            {t.edit}
          </button>
        )}
        {onInvite && (
          <button className="text-action" onClick={onInvite}>
            <QrCode size={15} />
            {g.inviteParticipantB}
          </button>
        )}
      </div>
      {ready && text.trim() && (
        <details onToggle={(e) => setRead(e.currentTarget.open)}>
          <summary>{t.listenTranslate}</summary>
          {read && (
            <ReadoutPanel
              text={text}
              initial={language}
              siteLanguage={siteLanguage}
            />
          )}
        </details>
      )}
    </div>
  );
}
