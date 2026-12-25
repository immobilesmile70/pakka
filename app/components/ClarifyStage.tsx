"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Phone,
} from "lucide-react";
import type { Comparison } from "../../lib/compare";
import type { Language } from "../../lib/languages";
import type { Row } from "../../lib/summary";
import { LanguagePicker } from "../controls";
import { DictateControl } from "./VoiceCapture";

const ease = [0.22, 1, 0.36, 1] as const;

export function ClarifyStage({
  rows,
  queue,
  cursor,
  flags,
  reviewed,
  dictateLanguage,
  configured,
  onDictateLanguageChange,
  onEditRow,
  onAcknowledgeFlags,
  onPrev,
  onNext,
  onBackToReveal,
  onOpenMediator,
  onRecordingChange,
  amplitudeRef,
}: {
  rows: Row[];
  queue: number[];
  cursor: number;
  flags: Comparison["flags"];
  reviewed: boolean;
  dictateLanguage: Language;
  configured: boolean;
  onDictateLanguageChange: (lang: Language) => void;
  onEditRow: (index: number, value: string) => void;
  onAcknowledgeFlags: (checked: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
  onBackToReveal: () => void;
  onOpenMediator: () => void;
  onRecordingChange: (recording: boolean) => void;
  amplitudeRef: React.RefObject<number>;
}) {
  const showFlagStep = flags.length > 0 && cursor === queue.length;
  const totalSteps = queue.length + (flags.length > 0 ? 1 : 0);
  const rowIndex = !showFlagStep ? queue[cursor] : -1;
  const term = rowIndex >= 0 ? rows[rowIndex] : undefined;
  const [touched, setTouched] = useState(false);

  const canAdvance = showFlagStep
    ? reviewed
    : !!term && term.value.trim().length > 0;

  const isLast = cursor >= totalSteps - 1;

  return (
    <div className="stage stage--clarify">
      <div className="clarify-progress">
        <div className="clarify-progress-bar" aria-hidden="true">
          {Array.from({ length: Math.max(1, totalSteps) }, (_, i) => (
            <span
              key={i}
              className={
                i < cursor ? "seg done" : i === cursor ? "seg active" : "seg"
              }
            />
          ))}
        </div>
        <span className="clarify-count">
          {showFlagStep
            ? `Final check · ${totalSteps} of ${totalSteps}`
            : `Issue ${cursor + 1} of ${totalSteps}`}
        </span>
      </div>

      <AnimatePresence mode="wait">
        {showFlagStep ? (
          <motion.div
            key="flags-step"
            className="clarify-body"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.26, ease }}
          >
            <div className="clarify-kicker">
              <AlertTriangle size={14} strokeWidth={2} />
              Independent check
            </div>
            <h1 className="stage-title">Check these review notes</h1>
            <p className="stage-sub">
              An independent review compared your original wording against the
              extracted terms.
            </p>

            <ul className="flag-list">
              {flags.map((f, i) => (
                <li key={i}>
                  <strong>
                    {f.kind} · {f.topic}
                  </strong>
                  <span>{f.detail}</span>
                </li>
              ))}
            </ul>

            <label className="check-row check-row--surface">
              <input
                type="checkbox"
                checked={reviewed}
                onChange={(e) => onAcknowledgeFlags(e.target.checked)}
              />
              <span>
                I’ve checked these notes and updated the agreed wording where
                needed.
              </span>
            </label>
          </motion.div>
        ) : term ? (
          <motion.div
            key={`term-${rowIndex}`}
            className="clarify-body"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.26, ease }}
          >
            <span className={`clarify-badge clarify-badge--${term.status}`}>
              {term.status === "conflicting" ? "Different accounts" : "Needs detail"}
              {" · "}
              {term.topic}
            </span>

            <h1 className="clarify-question">{term.question}</h1>

            {(term.a || term.b) && (
              <div className="clarify-sides">
                <button
                  type="button"
                  className={`side-choice side-choice--a ${term.a && term.value.trim() === term.a.trim() ? "is-selected" : ""}`}
                  disabled={!term.a}
                  onClick={() => {
                    onEditRow(rowIndex, term.a);
                    setTouched(false);
                  }}
                >
                  <span className="side-choice-label">
                    Participant A
                    {term.a && term.value.trim() === term.a.trim() && (
                      <Check size={14} strokeWidth={2.5} />
                    )}
                  </span>
                  <span className="side-choice-text">
                    {term.a || "Not stated"}
                  </span>
                  {term.a && <span className="side-choice-hint">Use this</span>}
                </button>

                <button
                  type="button"
                  className={`side-choice side-choice--b ${term.b && term.value.trim() === term.b.trim() ? "is-selected" : ""}`}
                  disabled={!term.b}
                  onClick={() => {
                    onEditRow(rowIndex, term.b);
                    setTouched(false);
                  }}
                >
                  <span className="side-choice-label">
                    Participant B
                    {term.b && term.value.trim() === term.b.trim() && (
                      <Check size={14} strokeWidth={2.5} />
                    )}
                  </span>
                  <span className="side-choice-text">
                    {term.b || "Not stated"}
                  </span>
                  {term.b && <span className="side-choice-hint">Use this</span>}
                </button>
              </div>
            )}

            <div className="clarify-input-wrap">
              <div className="clarify-input-head">
                <label htmlFor={`agreed-${rowIndex}`} className="field-label">
                  Agreed wording
                </label>
                <div className="clarify-tools">
                  <LanguagePicker
                    label="Dictation language"
                    language={dictateLanguage}
                    change={onDictateLanguageChange}
                    compact
                  />
                </div>
              </div>
              <input
                id={`agreed-${rowIndex}`}
                aria-label={`Agreed ${term.topic}`}
                className="text-input text-input--lg"
                maxLength={300}
                value={term.value}
                placeholder="Type agreed wording, or dictate"
                onChange={(e) => {
                  onEditRow(rowIndex, e.target.value);
                  setTouched(false);
                }}
              />

              <div className="clarify-voice-row">
                <DictateControl
                  language={dictateLanguage}
                  onApply={(value) => {
                    onEditRow(rowIndex, value);
                    setTouched(false);
                  }}
                  onRecordingChange={onRecordingChange}
                  amplitudeRef={amplitudeRef}
                />

                <button
                  type="button"
                  className="text-action mediator-trigger"
                  onClick={onOpenMediator}
                >
                  <Phone size={14} strokeWidth={1.9} />
                  {configured ? "Talk to Mediator" : "AI mediator"}
                </button>
              </div>

              {touched && !term.value.trim() && (
                <p className="inline-error" role="alert">
                  Pick A, pick B, or enter the shared wording before continuing.
                </p>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="stage-footer">
        <button
          type="button"
          className="btn btn--quiet"
          onClick={() => {
            setTouched(false);
            if (cursor > 0) onPrev();
            else onBackToReveal();
          }}
        >
          <ArrowLeft size={16} strokeWidth={1.8} />
          {cursor > 0 ? "Previous" : "All terms"}
        </button>

        <button
          type="button"
          className="btn btn--primary"
          disabled={!canAdvance && showFlagStep}
          onClick={() => {
            if (!canAdvance) {
              setTouched(true);
              return;
            }
            setTouched(false);
            onNext();
          }}
        >
          {isLast ? "Review agreement" : "Save & next"}
          <ArrowRight size={17} strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
}
