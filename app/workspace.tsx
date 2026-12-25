"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  AudioLines,
  LockKeyhole,
  Mic,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import type { Comparison } from "../lib/compare";
import { languages, type Language } from "../lib/languages";
import { issues, summary, type Row } from "../lib/summary";
import { LanguagePicker, message, post } from "./controls";
import { LivingField, type FieldState } from "./components/LivingField";
import { StageHeader } from "./components/StageHeader";
import { VoiceCapture } from "./components/VoiceCapture";
import { CompareReveal } from "./components/CompareReveal";
import { ClarifyStage } from "./components/ClarifyStage";
import { AgreementStage } from "./components/AgreementStage";
import { ReadoutPanel } from "./components/ReadoutPanel";
import { Sheet } from "./components/Sheet";
import { EvidencePanel } from "./jobs";
import { DubPanel, MediatorPanel } from "./optional";

const sides = ["a", "b"] as const;
type Side = (typeof sides)[number];
type Person = { language: Language; text: string };
type Stage =
  | "home"
  | "capture-a"
  | "capture-b"
  | "ready"
  | "processing"
  | "reveal"
  | "clarify"
  | "confirm";

type ActiveSheet =
  | null
  | "document"
  | "details"
  | "listen"
  | "mediator"
  | "dub"
  | "about"
  | "reset";

const blank: Record<Side, Person> = {
  a: { language: "en", text: "" },
  b: { language: "en", text: "" },
};

const sample: Record<Side, Person> = {
  a: {
    text: "I’ll deliver 20 wooden chairs on Friday for ₹5,000. Delivery is included.",
    language: "en",
  },
  b: {
    text: "I’m buying 20 wooden chairs for ₹6,000. They should arrive on Friday.",
    language: "en",
  },
};

const ease = [0.22, 1, 0.36, 1] as const;

const TECH_ROWS = [
  ["Sarvam 105B", "Extracts structured terms from both accounts"],
  ["Token Factory (GLM 5.3 Flash)", "Audits extracted terms for errors or omissions"],
  ["Sarvam Prism", "Classifies each term as aligned, conflicting, or unclear"],
  ["Saaras v4", "Voice recording and audio file transcription"],
  ["Dictate", "Spoken replacements with human-reviewed preview"],
  ["Mayura v1", "Translates questions and summaries into 10 Indian languages"],
  ["Bulbul v4 Flash", "Reads differences and summaries aloud"],
  ["Document AI", "Extracts text from quotation PDFs and photos"],
  ["Voice Agents", "Optional live mediation on unresolved terms"],
  ["Content Studio", "Optional single-speaker recording translation (cloning off)"],
] as const;

export default function Workspace({ configured }: { configured: boolean }) {
  const [stage, setStage] = useState<Stage>("home");
  const [people, setPeople] = useState<Record<Side, Person>>(blank);
  const [homeLanguage, setHomeLanguage] = useState<Language>("en");
  const [result, setResult] = useState<Comparison>();
  const [rows, setRows] = useState<Row[]>([]);
  const [error, setError] = useState("");
  const [checked, setChecked] = useState({ a: false, b: false });
  const [reviewed, setReviewed] = useState(false);
  const [dictateLanguage, setDictateLanguage] = useState<Language>("en");
  const [clarifyQueue, setClarifyQueue] = useState<number[]>([]);
  const [clarifyCursor, setClarifyCursor] = useState(0);
  const [isRecording, setIsRecording] = useState(false);
  const [activeSheet, setActiveSheet] = useState<ActiveSheet>(null);
  const [docTargetSide, setDocTargetSide] = useState<Side>("a");
  const [detailsTab, setDetailsTab] = useState<"notes" | "originals">("notes");
  const [aboutTab, setAboutTab] = useState<"how" | "tech">("how");
  const [listenSide, setListenSide] = useState<Side>("a");
  const [returnToEditor, setReturnToEditor] = useState(false);
  const [autoNext, setAutoNext] = useState<null | "capture-b" | "ready">(null);
  const autoTimer = useRef<number | undefined>(undefined);
  const compareAbort = useRef<AbortController | null>(null);
  const amplitudeRef = useRef<number>(0);

  function cancelAutoAdvance() {
    if (autoTimer.current !== undefined) {
      clearTimeout(autoTimer.current);
      autoTimer.current = undefined;
    }
    setAutoNext(null);
  }

  function scheduleAutoAdvance(target: "capture-b" | "ready") {
    cancelAutoAdvance();
    setAutoNext(target);
    autoTimer.current = window.setTimeout(() => {
      autoTimer.current = undefined;
      setAutoNext(null);
      setStage(target);
    }, 1600);
  }

  useEffect(() => {
    return () => {
      if (autoTimer.current !== undefined) clearTimeout(autoTimer.current);
    };
  }, []);

  const changePerson = (side: Side, fields: Partial<Person>) =>
    setPeople((old) => ({ ...old, [side]: { ...old[side], ...fields } }));

  const appendText = (side: Side, text: string) =>
    setPeople((old) => ({
      ...old,
      [side]: {
        ...old[side],
        text: [old[side].text, text].filter(Boolean).join("\n"),
      },
    }));

  const editRow = (index: number, value: string) => {
    setRows((old) => old.map((r, j) => (j === index ? { ...r, value } : r)));
    // Editing any term resets both confirmations.
    setChecked({ a: false, b: false });
  };

  const hasDraft = sides.some((s) => people[s].text.trim().length > 0) || !!result;
  const bothConfirmed = checked.a && checked.b;
  const openCount = rows.filter((r) => !r.value.trim()).length;
  const hasConflictOrUnclear =
    rows.some((r) => r.status !== "aligned") || (result?.flags.length ?? 0) > 0;

  // Map real app state to LivingField WebGL shader state.
  const fieldState: FieldState = useMemo(() => {
    if (isRecording) return "listening";
    switch (stage) {
      case "home":
        return "idle";
      case "capture-a":
        return people.a.text.trim().length >= 2 ? "ready" : "idle";
      case "ready":
        return "waiting";
      case "capture-b":
        return people.b.text.trim().length >= 2 ? "ready" : "waiting";
      case "processing":
        return "comparing";
      case "reveal":
        if (openCount === 0 && (reviewed || !(result?.flags.length ?? 0)))
          return "agreed";
        return hasConflictOrUnclear ? "conflict" : "ready";
      case "clarify":
        return "clarifying";
      case "confirm":
        return bothConfirmed ? "agreed" : "clarifying";
      default:
        return "idle";
    }
  }, [
    bothConfirmed,
    hasConflictOrUnclear,
    isRecording,
    openCount,
    people.a.text,
    people.b.text,
    result?.flags.length,
    reviewed,
    stage,
  ]);

  const activeSide: Side =
    stage === "capture-b" ? "b" : stage === "confirm" && checked.a && !checked.b ? "b" : "a";

  function handleHomeLanguage(lang: Language) {
    setHomeLanguage(lang);
    setPeople((old) => ({
      a: old.a.text ? old.a : { ...old.a, language: lang },
      b: old.b.text ? old.b : { ...old.b, language: lang },
    }));
    setDictateLanguage(lang);
  }

  function startFresh() {
    cancelAutoAdvance();
    setReturnToEditor(false);
    setError("");
    setPeople({
      a: { language: homeLanguage, text: "" },
      b: { language: homeLanguage, text: "" },
    });
    setResult(undefined);
    setRows([]);
    setChecked({ a: false, b: false });
    setReviewed(false);
    setStage("capture-a");
  }

  function loadExample() {
    cancelAutoAdvance();
    setReturnToEditor(true);
    setError("");
    setPeople({
      a: { ...sample.a, language: "en" },
      b: { ...sample.b, language: homeLanguage },
    });
    setResult(undefined);
    setRows([]);
    setChecked({ a: false, b: false });
    setReviewed(false);
    setStage("ready");
  }

  function restartAll() {
    cancelAutoAdvance();
    compareAbort.current?.abort();
    setPeople(blank);
    setHomeLanguage("en");
    setResult(undefined);
    setRows([]);
    setChecked({ a: false, b: false });
    setReviewed(false);
    setError("");
    setReturnToEditor(false);
    setActiveSheet(null);
    setStage("home");
  }

  async function runCompare(returnStage: Stage) {
    compareAbort.current?.abort();
    const ctrl = new AbortController();
    compareAbort.current = ctrl;
    setError("");
    setStage("processing");
    try {
      const response = await post("compare", people, ctrl.signal);
      const data: Comparison = await response.json();
      if (ctrl.signal.aborted) return;
      setResult(data);
      setRows(
        data.terms.map((t) => ({
          ...t,
          value: t.status === "aligned" && t.a && t.b ? t.a : "",
        })),
      );
      setReviewed(!data.flags.length);
      setChecked({ a: false, b: false });
      setDictateLanguage(people.a.language);
      setListenSide(people.b.language !== "en" ? "b" : "a");
      setStage("reveal");
    } catch (e) {
      if (ctrl.signal.aborted) {
        setStage(returnStage);
        return;
      }
      setError(message(e));
      setStage(returnStage);
    }
  }

  function openClarification(focusIndex?: number) {
    let queue: number[];
    if (typeof focusIndex === "number") {
      queue = [focusIndex];
    } else {
      const unresolved = rows
        .map((r, i) => ({ r, i }))
        .filter(({ r }) => !r.value.trim())
        .sort((x, y) => {
          const rank = (s: Row["status"]) =>
            s === "conflicting" ? 0 : s === "unclear" ? 1 : 2;
          return rank(x.r.status) - rank(y.r.status);
        })
        .map(({ i }) => i);
      queue = unresolved;
    }
    setClarifyQueue(queue);
    setClarifyCursor(0);
    setStage("clarify");
  }

  function addExtraTerm() {
    const newIndex = rows.length;
    setRows((old) => [
      ...old,
      {
        topic: "Additional term",
        value: "",
        a: "",
        b: "",
        status: "unclear",
        confidence: 0,
        question: "What else did you both agree to?",
      },
    ]);
    setChecked({ a: false, b: false });
    setActiveSheet(null);
    openClarification(newIndex);
  }

  function goHomeFromHeader() {
    if (!hasDraft || stage === "home") {
      setStage("home");
      return;
    }
    setActiveSheet("reset");
  }

  const unresolvedIssuesText = useMemo(() => issues(rows), [rows]);
  const originalIssuesText = useMemo(
    () =>
      result
        ? issues(
            rows.slice(0, result.terms.length).map((t) => ({
              ...t,
              value: t.status === "aligned" && t.a && t.b ? t.a : "",
            })),
          )
        : "",
    [result, rows],
  );
  const sharedSummaryText = useMemo(() => summary(rows), [rows]);

  const headerProps = (() => {
    switch (stage) {
      case "home":
        return {
          showLanguage: true,
          language: homeLanguage,
          onLanguageChange: handleHomeLanguage,
          languageLabel: "Preferred language",
        };
      case "capture-a":
        return {
          onHome: goHomeFromHeader,
          stepLabel: "Participant A",
          stepIndex: 0,
          stepTotal: 4,
          showLanguage: true,
          language: people.a.language,
          onLanguageChange: (lang: Language) => changePerson("a", { language: lang }),
          languageLabel: "Participant A language",
        };
      case "capture-b":
        return {
          onHome: goHomeFromHeader,
          stepLabel: "Participant B",
          stepIndex: 1,
          stepTotal: 4,
          showLanguage: true,
          language: people.b.language,
          onLanguageChange: (lang: Language) => changePerson("b", { language: lang }),
          languageLabel: "Participant B language",
        };
      case "ready":
        return {
          onHome: goHomeFromHeader,
          stepLabel: "Edit both sides",
          stepIndex: 1,
          stepTotal: 4,
          showLanguage: false,
        };
      case "processing":
        return {
          stepLabel: "Comparing",
          stepIndex: 2,
          stepTotal: 4,
          showLanguage: false,
        };
      case "reveal":
        return {
          onHome: goHomeFromHeader,
          stepLabel: "Compare",
          stepIndex: 2,
          stepTotal: 4,
          showLanguage: false,
        };
      case "clarify":
        return {
          onHome: goHomeFromHeader,
          stepLabel: "Clarify",
          stepIndex: 2,
          stepTotal: 4,
          showLanguage: false,
        };
      case "confirm":
        return {
          onHome: goHomeFromHeader,
          stepLabel: bothConfirmed ? "Confirmed" : "Confirm",
          stepIndex: 3,
          stepTotal: 4,
          showLanguage: false,
        };
    }
  })();

  const captureValid = (s: Side) =>
    people[s].text.trim().length >= 2 && people[s].text.length <= 12000;

  return (
    <MotionConfig reducedMotion="user">
      <LivingField
        state={fieldState}
        activeSide={activeSide}
        amplitudeRef={amplitudeRef}
      />

      <div className="shell">
        <StageHeader
          {...headerProps}
          rightSlot={
            stage === "home" ? undefined : (
              <button
                type="button"
                className="header-text-btn no-print"
                onClick={() => {
                  setAboutTab("how");
                  setActiveSheet("about");
                }}
              >
                About
              </button>
            )
          }
        />

        <main className="stage-host">
          <AnimatePresence mode="wait">
            {stage === "home" && (
              <motion.section
                key="home"
                className="stage stage--home"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <div className="home-center">
                  <h1 className="hero-title">What did you agree to?</h1>
                  <p className="hero-sub">
                    Two voices, side by side. Hear where you agree and settle
                    what’s unclear before saying yes.
                  </p>
                  <div className="home-actions">
                    <motion.button
                      type="button"
                      className="btn btn--primary btn--hero"
                      whileTap={{ scale: 0.97 }}
                      transition={{ type: "spring", stiffness: 480, damping: 30 }}
                      onClick={startFresh}
                    >
                      Start an agreement
                      <ArrowRight size={18} strokeWidth={2} />
                    </motion.button>
                    <button
                      type="button"
                      className="btn btn--ghost"
                      onClick={loadExample}
                    >
                      Try an example
                    </button>
                  </div>
                </div>
              </motion.section>
            )}

            {(stage === "capture-a" || stage === "capture-b") && (() => {
              const side: Side = stage === "capture-a" ? "a" : "b";
              const isA = side === "a";
              const valid = captureValid(side);
              const nextTarget: "capture-b" | "ready" =
                returnToEditor ? "ready" : isA ? "capture-b" : "ready";
              return (
                <motion.section
                  key={stage}
                  className={`stage stage--capture stage--${side}`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.26, ease }}
                >
                  <div className="capture-head">
                    <span className={`side-tag side-tag--${side}`}>
                      {isA ? "Side A" : "Side B · A is hidden"}
                    </span>
                    <h1 className="stage-title">Tell us your side.</h1>
                    <p className="stage-sub">
                      {isA
                        ? "Tap the mic and speak — we’ll move automatically to Side B when you finish."
                        : "Tap the mic and speak — we’ll open both versions to review right after."}
                    </p>
                  </div>

                  <VoiceCapture
                    language={people[side].language}
                    side={side}
                    onText={(text) => {
                      appendText(side, text);
                      if (text.trim().length >= 2) {
                        scheduleAutoAdvance(nextTarget);
                      }
                    }}
                    onRecordingChange={(recording) => {
                      setIsRecording(recording);
                      if (recording) cancelAutoAdvance();
                    }}
                    amplitudeRef={amplitudeRef}
                    onOpenDocument={() => {
                      cancelAutoAdvance();
                      setDocTargetSide(side);
                      setActiveSheet("document");
                    }}
                  />

                  {autoNext && (
                    <div className="auto-advance-bar" role="status" aria-live="polite">
                      <span className="auto-advance-info">
                        <span className="auto-advance-dot" aria-hidden="true" />
                        {autoNext === "capture-b"
                          ? "Got Side A — moving to Side B…"
                          : "Got Side B — opening review…"}
                      </span>
                      <button
                        type="button"
                        className="text-action"
                        onClick={cancelAutoAdvance}
                      >
                        Stay &amp; edit
                      </button>
                    </div>
                  )}

                  <div className="transcript-wrap">
                    <textarea
                      aria-label={`Participant ${side.toUpperCase()} submission`}
                      className="transcript-area"
                      lang={people[side].language}
                      maxLength={12000}
                      placeholder={
                        isA
                          ? "Price, quantities, dates, delivery — or tap the mic above."
                          : "What are you expecting? Include price, timing, and conditions."
                      }
                      value={people[side].text}
                      onFocus={cancelAutoAdvance}
                      onChange={(e) => {
                        cancelAutoAdvance();
                        setError("");
                        changePerson(side, { text: e.target.value });
                      }}
                    />
                    {people[side].text && (
                      <div className="transcript-meta">
                        <span>
                          {people[side].text.length > 10000
                            ? `${people[side].text.length.toLocaleString()} / 12,000`
                            : ""}
                        </span>
                        <button
                          type="button"
                          className="clear-inline"
                          onClick={() => {
                            cancelAutoAdvance();
                            changePerson(side, { text: "" });
                          }}
                        >
                          <RotateCcw size={12} strokeWidth={2} />
                          Clear
                        </button>
                      </div>
                    )}
                  </div>

                  {error && (
                    <p className="inline-error" role="alert">
                      {error}
                    </p>
                  )}

                  <div className="stage-footer">
                    <button
                      type="button"
                      className="btn btn--quiet"
                      onClick={() => {
                        cancelAutoAdvance();
                        if (returnToEditor) setStage("ready");
                        else setStage(isA ? "home" : "capture-a");
                      }}
                    >
                      <ArrowLeft size={16} strokeWidth={1.8} />
                      Back
                    </button>

                    <motion.button
                      type="button"
                      className="btn btn--primary"
                      disabled={!valid || isRecording}
                      whileTap={valid ? { scale: 0.97 } : undefined}
                      transition={{ type: "spring", stiffness: 480, damping: 30 }}
                      onClick={() => {
                        cancelAutoAdvance();
                        setStage(nextTarget);
                      }}
                    >
                      {returnToEditor
                        ? `Save Side ${side.toUpperCase()}`
                        : isA
                          ? "Next: Participant B"
                          : "Review both sides"}
                      <ArrowRight size={17} strokeWidth={1.9} />
                    </motion.button>
                  </div>
                </motion.section>
              );
            })()}

            {stage === "ready" && (
              <motion.section
                key="ready"
                className="stage stage--ready"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <div className="stage-top-copy">
                  <h1 className="stage-title">Review both versions.</h1>
                  <p className="stage-sub">
                    Edit either side directly, choose languages, or re-record
                    before continuing to comparison.
                  </p>
                </div>

                <div className="ready-pair">
                  {sides.map((side) => (
                    <article
                      key={side}
                      className={`ready-card ready-card--${side}`}
                    >
                      <div className="ready-card-head">
                        <span className={`side-tag side-tag--${side}`}>
                          Participant {side.toUpperCase()}
                        </span>
                        <LanguagePicker
                          language={people[side].language}
                          change={(language) => changePerson(side, { language })}
                          label={`Participant ${side.toUpperCase()} language`}
                          compact
                        />
                      </div>
                      <textarea
                        aria-label={`Participant ${side.toUpperCase()} submission`}
                        className="ready-textarea"
                        lang={people[side].language}
                        maxLength={12000}
                        placeholder={
                          side === "a"
                            ? "Participant A’s version of the deal"
                            : "Participant B’s version of the deal"
                        }
                        value={people[side].text}
                        onChange={(e) => {
                          setError("");
                          changePerson(side, { text: e.target.value });
                        }}
                      />
                      <div className="ready-card-foot">
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => {
                            setReturnToEditor(true);
                            setStage(side === "a" ? "capture-a" : "capture-b");
                          }}
                        >
                          <Mic size={14} strokeWidth={1.8} />
                          Voice / doc
                        </button>
                        {people[side].text && (
                          <button
                            type="button"
                            className="text-action text-action--subtle"
                            onClick={() => changePerson(side, { text: "" })}
                          >
                            Clear
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
                </div>

                {error && (
                  <p className="inline-error" role="alert">
                    {error}
                  </p>
                )}

                <div className="stage-footer">
                  <button
                    type="button"
                    className="btn btn--quiet"
                    onClick={() => setActiveSheet("reset")}
                  >
                    <RotateCcw size={15} strokeWidth={1.8} />
                    Start over
                  </button>
                  <motion.button
                    type="button"
                    className="btn btn--primary"
                    disabled={!captureValid("a") || !captureValid("b")}
                    whileTap={{ scale: 0.97 }}
                    transition={{ type: "spring", stiffness: 480, damping: 30 }}
                    onClick={() => void runCompare("ready")}
                  >
                    Continue to comparison
                    <ArrowRight size={17} strokeWidth={1.9} />
                  </motion.button>
                </div>
              </motion.section>
            )}

            {stage === "processing" && (
              <motion.section
                key="processing"
                className="stage stage--processing"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.32, ease }}
              >
                <div className="processing-center" role="status" aria-live="polite">
                  <h1 className="processing-title">
                    Checking the agreement…
                  </h1>
                  <p className="processing-sub">
                    Understanding each person’s expectations and checking for
                    differences.
                  </p>
                  <div className="processing-pulse" aria-hidden="true">
                    <span />
                  </div>
                  <p className="processing-caption">
                    Extract terms · Compare differences · Independent review
                  </p>
                  <button
                    type="button"
                    className="btn btn--ghost"
                    onClick={() => compareAbort.current?.abort()}
                  >
                    Cancel
                  </button>
                </div>
              </motion.section>
            )}

            {stage === "reveal" && result && (
              <motion.section
                key="reveal"
                className="stage-wrap"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.24, ease }}
              >
                <CompareReveal
                  rows={rows}
                  flags={result.flags}
                  reviewed={reviewed}
                  onBack={() => setStage("ready")}
                  onResolve={() => openClarification()}
                  onConfirm={() => setStage("confirm")}
                  onOpenDetails={() => {
                    setDetailsTab("notes");
                    setActiveSheet("details");
                  }}
                  onOpenListen={() => {
                    setListenSide(people.b.language !== "en" ? "b" : "a");
                    setActiveSheet("listen");
                  }}
                />
              </motion.section>
            )}

            {stage === "clarify" && result && (
              <motion.section
                key="clarify"
                className="stage-wrap"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.24, ease }}
              >
                <ClarifyStage
                  rows={rows}
                  queue={clarifyQueue}
                  cursor={clarifyCursor}
                  flags={result.flags}
                  reviewed={reviewed}
                  dictateLanguage={dictateLanguage}
                  configured={configured}
                  onDictateLanguageChange={setDictateLanguage}
                  onEditRow={editRow}
                  onAcknowledgeFlags={setReviewed}
                  onPrev={() => setClarifyCursor((c) => Math.max(0, c - 1))}
                  onNext={() => {
                    const totalSteps =
                      clarifyQueue.length + (result.flags.length > 0 ? 1 : 0);
                    if (clarifyCursor < totalSteps - 1) {
                      setClarifyCursor((c) => c + 1);
                    } else if (rows.some((r) => !r.value.trim())) {
                      openClarification();
                    } else {
                      setStage("confirm");
                    }
                  }}
                  onBackToReveal={() => setStage("reveal")}
                  onOpenMediator={() => setActiveSheet("mediator")}
                  onRecordingChange={setIsRecording}
                  amplitudeRef={amplitudeRef}
                />
              </motion.section>
            )}

            {stage === "confirm" && result && (
              <motion.section
                key="confirm"
                className="stage-wrap"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.28, ease }}
              >
                <AgreementStage
                  rows={rows}
                  languagesBySide={{
                    a: people.a.language,
                    b: people.b.language,
                  }}
                  checked={checked}
                  onToggleCheck={(side, value) =>
                    setChecked((old) => ({ ...old, [side]: value }))
                  }
                  onEdit={() => {
                    setChecked({ a: false, b: false });
                    setStage("reveal");
                  }}
                  onReset={() => setActiveSheet("reset")}
                  onOpenListen={() => {
                    setListenSide(people.b.language !== "en" ? "b" : "a");
                    setActiveSheet("listen");
                  }}
                  onOpenDub={() => setActiveSheet("dub")}
                />
              </motion.section>
            )}
          </AnimatePresence>
        </main>

        <footer className="bottombar no-print">
          {stage === "home" ? (
            <div className="home-foot">
              <span className="privacy-line">
                <LockKeyhole size={13} strokeWidth={1.9} />
                Drafts stay in this tab. AI features send text &amp; media to Sarvam.
              </span>
              <div className="foot-links">
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => setActiveSheet("dub")}
                >
                  <AudioLines size={13} strokeWidth={1.9} />
                  Translate recording
                </button>
                <span className="dot-sep" aria-hidden="true">·</span>
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => {
                    setAboutTab("how");
                    setActiveSheet("about");
                  }}
                >
                  About &amp; AI
                </button>
              </div>
            </div>
          ) : (
            <div className="flow-foot">
              <span>{languages[people[activeSide].language]} · Local tab draft</span>
              {stage !== "confirm" && (
                <button
                  type="button"
                  className="text-action text-action--subtle"
                  onClick={() => setActiveSheet("dub")}
                >
                  <AudioLines size={13} strokeWidth={1.8} />
                  Translate recording
                </button>
              )}
            </div>
          )}
        </footer>
      </div>

      {/* Contextual Dialogs */}
      <Sheet
        open={activeSheet === "document"}
        onClose={() => setActiveSheet(null)}
        title="Add a document"
        subtitle={`Participant ${docTargetSide.toUpperCase()} · ${languages[people[docTargetSide].language]}`}
      >
        <EvidencePanel
          language={people[docTargetSide].language}
          onAdd={(text) => appendText(docTargetSide, text)}
          onClose={() => setActiveSheet(null)}
        />
      </Sheet>

      <Sheet
        open={activeSheet === "details" && !!result}
        onClose={() => setActiveSheet(null)}
        title="Agreement details"
        subtitle="Model evidence, independent check, and original accounts"
        wide
      >
        {result && (
          <div className="details-sheet">
            <div className="segmented" role="tablist" aria-label="Detail view">
              <button
                type="button"
                role="tab"
                aria-selected={detailsTab === "notes"}
                className={detailsTab === "notes" ? "is-active" : ""}
                onClick={() => setDetailsTab("notes")}
              >
                Terms &amp; review
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={detailsTab === "originals"}
                className={detailsTab === "originals" ? "is-active" : ""}
                onClick={() => setDetailsTab("originals")}
              >
                Original accounts
              </button>
            </div>

            {detailsTab === "notes" ? (
              <div className="details-body">
                {result.flags.length > 0 ? (
                  <div className="audit-box">
                    <h3>Independent review notes</h3>
                    <ul className="flag-list">
                      {result.flags.map((f, i) => (
                        <li key={i}>
                          <strong>
                            {f.kind} · {f.topic}
                          </strong>
                          <span>{f.detail}</span>
                        </li>
                      ))}
                    </ul>
                    <label className="check-row">
                      <input
                        type="checkbox"
                        checked={reviewed}
                        onChange={(e) => setReviewed(e.target.checked)}
                      />
                      <span>
                        I’ve checked these notes and updated terms where needed.
                      </span>
                    </label>
                  </div>
                ) : (
                  <p className="sheet-note">
                    Independent review found no extraction errors or omissions.
                  </p>
                )}

                <ul className="evidence-list">
                  {rows.map((term, i) => (
                    <li key={i} className="evidence-row">
                      <div>
                        <strong>{term.topic}</strong>
                        <span className="evidence-meta">
                          {term.status}
                          {i < result.terms.length
                            ? ` · ${Math.round(term.confidence * 100)}% confidence`
                            : " · Added by participants"}
                        </span>
                        {term.value && (
                          <span className="evidence-agreed">
                            Agreed: {term.value}
                          </span>
                        )}
                      </div>
                      <div className="evidence-row-actions">
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => {
                            setActiveSheet(null);
                            openClarification(i);
                          }}
                        >
                          Edit
                        </button>
                        {i >= result.terms.length && (
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={`Remove ${term.topic}`}
                            onClick={() => {
                              setRows((old) => old.filter((_, j) => j !== i));
                              setChecked({ a: false, b: false });
                            }}
                          >
                            <Trash2 size={14} strokeWidth={1.8} />
                          </button>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="sheet-actions">
                  <button
                    type="button"
                    className="btn btn--chip"
                    disabled={rows.length >= 16}
                    onClick={addExtraTerm}
                  >
                    <Plus size={15} strokeWidth={1.9} />
                    Add term
                  </button>
                </div>
              </div>
            ) : (
              <div className="originals-grid">
                {sides.map((s) => (
                  <div key={s} className={`original-box original-box--${s}`}>
                    <span className={`side-tag side-tag--${s}`}>
                      Participant {s.toUpperCase()} · {languages[people[s].language]}
                    </span>
                    <p lang={people[s].language}>{people[s].text}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Sheet>

      <Sheet
        open={activeSheet === "listen"}
        onClose={() => setActiveSheet(null)}
        title={stage === "confirm" ? "Listen & translate" : "Listen to differences"}
        subtitle="Powered by Mayura translation and Bulbul speech"
        wide
      >
        <div className="listen-sheet">
          {people.a.language !== people.b.language && (
            <div className="segmented" role="tablist" aria-label="Participant language">
              {sides.map((s) => (
                <button
                  key={s}
                  type="button"
                  role="tab"
                  aria-selected={listenSide === s}
                  className={listenSide === s ? "is-active" : ""}
                  onClick={() => setListenSide(s)}
                >
                  Participant {s.toUpperCase()} ({languages[people[s].language]})
                </button>
              ))}
            </div>
          )}
          <ReadoutPanel
            key={`${stage}-${listenSide}-${people[listenSide].language}`}
            text={
              stage === "confirm"
                ? sharedSummaryText
                : originalIssuesText || sharedSummaryText
            }
            initial={people[listenSide].language}
          />
        </div>
      </Sheet>

      <Sheet
        open={activeSheet === "mediator"}
        onClose={() => setActiveSheet(null)}
        title="Talk to Mediator"
        subtitle="Optional voice walkthrough of unresolved points"
      >
        <MediatorPanel configured={configured} issues={unresolvedIssuesText} />
      </Sheet>

      <Sheet
        open={activeSheet === "dub"}
        onClose={() => setActiveSheet(null)}
        title="Translate a recording"
        subtitle="Separate translated audio copy — does not change your agreement"
      >
        <DubPanel
          defaultSource={people.a.language}
          defaultTarget={
            people.b.language !== people.a.language
              ? people.b.language
              : people.a.language === "en"
                ? "hi"
                : "en"
          }
        />
      </Sheet>

      <Sheet
        open={activeSheet === "about"}
        onClose={() => setActiveSheet(null)}
        title="About PAKKA?"
        subtitle="Voice-first agreement verification for two people"
        wide
      >
        <div className="segmented" role="tablist" aria-label="About sections">
          <button
            type="button"
            role="tab"
            aria-selected={aboutTab === "how"}
            className={aboutTab === "how" ? "is-active" : ""}
            onClick={() => setAboutTab("how")}
          >
            How it works
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={aboutTab === "tech"}
            className={aboutTab === "tech" ? "is-active" : ""}
            onClick={() => setAboutTab("tech")}
          >
            Sarvam technologies
          </button>
        </div>

        {aboutTab === "how" ? (
          <div className="about-copy">
            <ol className="how-list">
              <li>
                Each person chooses their language and speaks or types their
                understanding of the deal privately on this device.
              </li>
              <li>
                PAKKA? compares both accounts side by side, highlights
                differences, and flags any omissions or errors.
              </li>
              <li>
                Resolve one open point at a time by tapping either version,
                typing, or dictating a replacement.
              </li>
              <li>
                Both participants read or listen to the same wording and confirm
                before printing or saving a PDF. Editing clears confirmations.
              </li>
            </ol>
            <p className="sheet-note">
              AI can make mistakes. Always verify names, figures, and dates
              against the originals. This MVP has no accounts, database, remote
              link, or electronic signature verification. Reloading clears the
              draft.
            </p>
          </div>
        ) : (
          <div className="about-copy">
            <p className="sheet-copy">
              PAKKA? integrates ten Sarvam AI products across eleven languages
              (ten Indian languages plus English), invoked only when useful.
            </p>
            <ul className="tech-list">
              {TECH_ROWS.map(([name, role]) => (
                <li key={name}>
                  <strong>{name}</strong>
                  <span>{role}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Sheet>

      <Sheet
        open={activeSheet === "reset"}
        onClose={() => setActiveSheet(null)}
        title="Start over?"
        subtitle="All entries, corrections, and confirmations in this tab will be cleared."
      >
        <div className="sheet-actions">
          <button
            type="button"
            className="btn btn--quiet"
            onClick={() => setActiveSheet(null)}
          >
            Keep working
          </button>
          <button
            type="button"
            className="btn btn--danger"
            onClick={restartAll}
          >
            Clear and restart
          </button>
        </div>
      </Sheet>
    </MotionConfig>
  );
}
