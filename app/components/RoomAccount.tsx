"use client";
import { guideUI } from "../../lib/guide-ui";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, LockKeyhole, PencilLine, QrCode } from "lucide-react";
import type { Language } from "../../lib/languages";
import { UI } from "../../lib/ui";
import { message, post, LanguagePicker } from "../controls";
import { VoiceCapture } from "./VoiceCapture";
import { Presence } from "./Presence";
import { Sheet } from "./Sheet";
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
  const [details, setDetails] = useState(false);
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
          ctrl.signal,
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
  const capture = (simple: boolean) => (
    <VoiceCapture
      simple={simple}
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
        setDetails(false);
        onDocument();
      }}
    />
  );
  const input = (
    <textarea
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
      <h1 className="guide-title">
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
          <button className="btn btn--primary" disabled={busy} onClick={onLock}>
            <LockKeyhole size={16} />
            {busy ? g.locking : g.lock}
          </button>
        </>
      ) : (
        <>
          <p className="guide-note">
            <LockKeyhole size={14} /> {g.privateHint}
          </p>
          {!details && capture(true)}
          {!details && input}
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
      {(failure || error) && (
        <p className="inline-error" role="alert">
          {failure || error}
        </p>
      )}
      <div className="guide-tools">
        {failure && (
          <button
            className="text-action"
            onClick={() => setPreview({ source: text, language, points: [] })}
          >
            {g.reviewOriginalOnly}
          </button>
        )}
        {!busy && (
          <button
            className="text-action"
            disabled={recording}
            onClick={() => {
              interrupt();
              setDetails(true);
            }}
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
      <Sheet
        open={details}
        onClose={() => {
          onRecording(false);
          setDetails(false);
        }}
        title={t.edit}
        closeLabel={t.close}
      >
        <LanguagePicker
          label={g.languageLabel(sideLetter)}
          language={language}
          change={(language) => change({ language })}
        />
        {capture(false)}
        {input}
        {text.trim() && (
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
        <div className="sheet-actions">
          <button
            className="btn btn--primary"
            disabled={recording}
            onClick={() => setDetails(false)}
          >
            {g.done}
          </button>
        </div>
      </Sheet>
    </div>
  );
}
