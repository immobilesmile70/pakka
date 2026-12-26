"use client";
import {guideUI} from "../../lib/guide-ui";
import {dialogUI} from "../../lib/dialog-ui";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  Languages,
  LoaderCircle,
  Phone,
  ShieldCheck,
} from "lucide-react";
import type { Comparison } from "../../lib/compare";
import type { Language } from "../../lib/languages";
import type { Row } from "../../lib/summary";
import type { UIStrings } from "../../lib/ui";
import type { ExtraUI } from "../../lib/ui-extra";
import { LanguagePicker, post } from "../controls";
import { DictateControl } from "./VoiceCapture";

const ease = [0.22, 1, 0.36, 1] as const;

export function ClarifyStage({
  manual=false,busy=false,
  rows,
  queue,
  cursor,
  flags,
  reviewed,
  dictateLanguage,
  siteLanguage,
  configured,
  t,
  tx,
  onDictateLanguageChange,
  onEditRow,
  onAcknowledgeFlags,
  onPrev,
  onNext,
  onBackToReveal,
  onOpenMediator,
  inCall,
  onRecordingChange,
  amplitudeRef,
}: {
  manual?:boolean;busy?:boolean;
  rows: Row[];
  queue: number[];
  cursor: number;
  flags: Comparison["flags"];
  reviewed: boolean;
  dictateLanguage: Language;
  siteLanguage: Language;
  configured: boolean;
  t: UIStrings;
  tx: ExtraUI;
  onDictateLanguageChange: (lang: Language) => void;
  onEditRow: (index: number, value: string) => void;
  onAcknowledgeFlags: (checked: boolean) => void;
  onPrev: () => void;
  onNext: () => void;
  onBackToReveal: () => void;
  inCall: boolean;
  onOpenMediator?: () => void;
  onRecordingChange: (recording: boolean) => void;
  amplitudeRef: React.RefObject<number>;
}) {
  const g = guideUI[siteLanguage];
  const d = dialogUI[siteLanguage];
  const showFlagStep = flags.length > 0 && cursor === queue.length;
  const totalSteps = queue.length + (flags.length > 0 ? 1 : 0);
  const rowIndex = !showFlagStep ? queue[cursor] : -1;
  const term = rowIndex >= 0 ? rows[rowIndex] : undefined;
  const [touched, setTouched] = useState(false);
  const [translatedQ, setTranslatedQ] = useState("");
  const [translatingQ, setTranslatingQ] = useState(false);
  const [recheckMsg, setRecheckMsg] = useState<{
    warning?: string;
    ok: boolean;
    source: string;
  } | null>(null);
  const [rechecking, setRechecking] = useState(false);

  useEffect(() => {
    setTranslatedQ("");
    setRecheckMsg(null);
    setTouched(false);
  }, [rowIndex]);

  const canAdvance = showFlagStep
    ? reviewed
    : !!term && term.value.trim().length > 0;

  const isLast = cursor >= totalSteps - 1;

  async function translateQuestion() {
    if (!term) return;
    const targetLang = siteLanguage !== "en" ? siteLanguage : dictateLanguage;
    if (targetLang === "en") return;
    setTranslatingQ(true);
    try {
      const payload = `${term.question}\n${term.explanation}`;
      const res = await (
        await post("translate", { text: payload, language: targetLang })
      ).json();
      setTranslatedQ(res.text);
    } catch {
      setTranslatedQ("");
    } finally {
      setTranslatingQ(false);
    }
  }

  async function runRecheck() {
    if (!term || !term.value.trim()) return;
    setRechecking(true);
    setRecheckMsg(null);
    try {
      const res = await (
        await post("recheck", {
          topic: term.topic,
          a: term.a,
          b: term.b,
          value: term.value,
          siblings: rows
            .filter((_, i) => i !== rowIndex && rows[i].value.trim())
            .map((r) => ({ topic: r.topic, value: r.value })),
        })
      ).json();
      setRecheckMsg(res);
    } catch {
      setRecheckMsg(null);
    } finally {
      setRechecking(false);
    }
  }

  const badgeLabel = (item: Row) => {
    if (!manual && item.value.trim()) return t.resolved;
    switch (item.status) {
      case "conflicting":
        return t.diffAccounts;
      case "missing":
        return tx.missing;
      case "ambiguous":
        return tx.ambiguous;
      case "needs_confirmation":
        return tx.needsConfirmation;
      default:
        return t.needsDetail;
    }
  };

  return (
    <div className="stage stage--clarify">
      <div className="clarify-progress" style={manual?{display:"none"}:undefined}>
        <div className="clarify-progress-bar" aria-hidden="true">
          {Array.from({ length: Math.max(1, totalSteps) }, (_, i) => (
            <span
              key={i}
              className={
                (i < queue.length ? rows[queue[i]]?.value.trim() : reviewed)
                  ? "seg done"
                  : i === cursor
                    ? "seg active"
                    : "seg"
              }
            />
          ))}
        </div>
        <span className="clarify-count">
          {showFlagStep
            ? t.finalCheckOf(totalSteps)
            : t.issueOf(cursor + 1, totalSteps)}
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
              {t.detailsTitle}
            </div>
            <h1 className="stage-title">{t.checkNotesTitle}</h1>
            <p className="stage-sub">{t.checkNotesSub}</p>

            <ul className="flag-list">
              {flags.map((f, i) => (
                <li key={i}>
                  <strong>
                    {f.kind} · {f.severity} · {f.topic}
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
              <span>{t.ackNotes}</span>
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
            <div className="clarify-top-meta">
              <span
                className={`clarify-badge clarify-badge--${term.value.trim() ? "aligned" : term.status === "missing" || term.status === "ambiguous" ? "unclear" : term.status}`}
              >
                {term.value.trim() && <Check size={14} />}
                {badgeLabel(term)} · {term.topic}
              </span>
              {(siteLanguage !== "en" || dictateLanguage !== "en") && (
                <button
                  type="button"
                  className="text-action"
                  disabled={translatingQ}
                  onClick={translateQuestion}
                >
                  {translatingQ ? (
                    <LoaderCircle className="spin" size={13} />
                  ) : (
                    <Languages size={13} />
                  )}
                  {tx.translateQuestion}
                </button>
              )}
            </div>

            <h1 className="clarify-question">{term.question}</h1>
            {term.explanation && (
              <p className="clarify-explanation">{term.explanation}</p>
            )}
            {translatedQ && (
              <p
                className="clarify-translation"
                lang={siteLanguage !== "en" ? siteLanguage : dictateLanguage}
              >
                {translatedQ}
              </p>
            )}

            {term.financialImpact && (
              <div className="clarify-impact">
                <Calculator size={15} strokeWidth={2} />
                <div>
                  <strong>{tx.financialImpact}</strong>
                  <span>{term.financialImpact.summary}</span>
                  <code>{term.financialImpact.formula}</code>
                </div>
              </div>
            )}

            {(term.a || term.b) && (
              <div className="clarify-sides">
                <button
                  type="button"
                  className={`side-choice side-choice--a ${term.a && term.value.trim() === term.a.trim() ? "is-selected" : ""}`}
                  disabled={!term.a}
                  onClick={() => {
                    onEditRow(rowIndex, term.a);
                    setTouched(false);
                    setRecheckMsg(null);
                  }}
                >
                  <span className="side-choice-label">
                    {t.participantA}
                    {term.a && term.value.trim() === term.a.trim() && (
                      <Check size={14} strokeWidth={2.5} />
                    )}
                  </span>
                  <span className="side-choice-text">
                    {term.a || t.notStated}
                  </span>
                  {term.sourceExcerptA && term.sourceExcerptA !== term.a && (
                    <span className="side-choice-excerpt">
                      “{term.sourceExcerptA}”
                    </span>
                  )}
                  {term.a && (
                    <span className="side-choice-hint">{t.useThis}</span>
                  )}
                </button>

                <button
                  type="button"
                  className={`side-choice side-choice--b ${term.b && term.value.trim() === term.b.trim() ? "is-selected" : ""}`}
                  disabled={!term.b}
                  onClick={() => {
                    onEditRow(rowIndex, term.b);
                    setTouched(false);
                    setRecheckMsg(null);
                  }}
                >
                  <span className="side-choice-label">
                    {t.participantB}
                    {term.b && term.value.trim() === term.b.trim() && (
                      <Check size={14} strokeWidth={2.5} />
                    )}
                  </span>
                  <span className="side-choice-text">
                    {term.b || t.notStated}
                  </span>
                  {term.sourceExcerptB && term.sourceExcerptB !== term.b && (
                    <span className="side-choice-excerpt">
                      “{term.sourceExcerptB}”
                    </span>
                  )}
                  {term.b && (
                    <span className="side-choice-hint">{t.useThis}</span>
                  )}
                </button>
              </div>
            )}

            <div className="clarify-input-wrap">
              <div className="clarify-input-head">
                <label htmlFor={`agreed-${rowIndex}`} className="field-label">
                  {manual ? g.proposedWording : t.agreedWording}
                </label>
                {!inCall && (
                  <div className="clarify-tools">
                    <LanguagePicker
                      label={d.dictationLanguage}
                      language={dictateLanguage}
                      change={onDictateLanguageChange}
                      compact
                    />
                  </div>
                )}
              </div>
              <input
                id={`agreed-${rowIndex}`}
                aria-label={d.agreedLabel(term.topic)}
                className="text-input text-input--lg"
                maxLength={400}
                value={term.value}
                placeholder={inCall ? t.agreedWording : t.clarifyPlaceholder}
                onChange={(e) => {
                  onEditRow(rowIndex, e.target.value);
                  setTouched(false);
                  setRecheckMsg(null);
                }}
              />

              <div className="clarify-voice-row">
                {!inCall && (
                  <DictateControl
                    language={dictateLanguage}
                    siteLanguage={siteLanguage}
                    t={t}
                    onApply={(value) => {
                      onEditRow(rowIndex, value);
                      setTouched(false);
                      setRecheckMsg(null);
                    }}
                    onRecordingChange={onRecordingChange}
                    amplitudeRef={amplitudeRef}
                  />
                )}

                {term.value.trim() && (
                  <button
                    type="button"
                    className="text-action"
                    disabled={rechecking}
                    onClick={runRecheck}
                  >
                    {rechecking ? (
                      <LoaderCircle className="spin" size={14} />
                    ) : (
                      <ShieldCheck size={14} strokeWidth={1.9} />
                    )}
                    {tx.recheckBtn}
                  </button>
                )}

                {onOpenMediator && rows.some((row) => !row.value.trim()) && (
                  <button
                    type="button"
                    className="text-action mediator-trigger"
                    onClick={onOpenMediator}
                  >
                    <Phone size={14} strokeWidth={1.9} />
                    {configured ? t.talkMediator : t.aiMediator}
                  </button>
                )}
              </div>

              {recheckMsg?.warning && (
                <p className="clarify-advisory" role="status">
                  <AlertTriangle size={14} />
                  <span>{recheckMsg.warning}</span>
                </p>
              )}
              {recheckMsg && !recheckMsg.warning && recheckMsg.ok && (
                <p className="clarify-ok" role="status">
                  <Check size={14} />
                  <span>{d.looksClear}</span>
                </p>
              )}

              {touched && !term.value.trim() && (
                <p className="inline-error" role="alert">
                  {t.pickOrEnter}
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
          {cursor > 0 ? t.previous : t.allTerms}
        </button>

        <button
          type="button"
          className="btn btn--primary"
          disabled={busy||(!canAdvance && showFlagStep)}
          onClick={() => {
            if (!canAdvance) {
              setTouched(true);
              return;
            }
            setTouched(false);
            onNext();
          }}
        >
          {manual?guideUI[siteLanguage].propose:isLast ? t.reviewAgreement : t.saveNext}
          <ArrowRight size={17} strokeWidth={1.9} />
        </button>
      </div>
    </div>
  );
}
