"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Printer,
  RotateCcw,
  Volume2,
} from "lucide-react";
import type { Language } from "../../lib/languages";
import { summary, type Row } from "../../lib/summary";
import type { UIStrings } from "../../lib/ui";
import { ReadoutPanel } from "./ReadoutPanel";
import { CoworkChecklist } from "./CoworkChecklist";

const ease = [0.22, 1, 0.36, 1] as const;

export function AgreementStage({
  rows,
  language,
  languagesBySide,
  checked,
  t,
  onToggleCheck,
  onEdit,
  onReset,
  onOpenListen,
  onOpenDub,
}: {
  rows: Row[];
  language: Language;
  languagesBySide: { a: Language; b: Language };
  checked: { a: boolean; b: boolean };
  t: UIStrings;
  onToggleCheck: (side: "a" | "b", value: boolean) => void;
  onEdit: () => void;
  onReset: () => void;
  onOpenListen: () => void;
  onOpenDub: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [page, setPage] = useState(0);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const complete = checked.a && checked.b;
  const text = summary(rows);
  const showInlineReadouts =
    languagesBySide.a !== "en" || languagesBySide.b !== "en";
  const pageSize = compact ? (showInlineReadouts ? 2 : 3) : 4;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = rows.slice(safePage * pageSize, safePage * pageSize + pageSize);

  async function copySummary() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in insecure contexts.
    }
  }

  return (
    <div className={`stage stage--agreement ${complete ? "is-complete" : ""}`}>
      <div className="agreement-head">
        {complete && (
          <motion.div
            className="pakka-seal"
            aria-hidden="true"
            initial={{ scale: 0.65, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 360, damping: 24 }}
          >
            <Check size={24} strokeWidth={2.5} />
          </motion.div>
        )}
        <motion.h1
          key={complete ? "pakka" : "confirm"}
          className={complete ? "hero-pakka" : "stage-title"}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease }}
        >
          {complete ? t.pakkaTitle : t.confirmTitle}
        </motion.h1>
        <p className="stage-sub">
          {complete ? t.pakkaSub : t.confirmSub}
        </p>
      </div>

      <section className="record-sheet" aria-label="Shared wording">
        <div className="record-rows record-rows--screen">
          {visibleRows.map((t, i) => (
            <div className="record-row" key={`${safePage}-${i}`}>
              <span className="record-topic">{t.topic}</span>
              <span className="record-value">{t.value}</span>
            </div>
          ))}
        </div>
        <div className="record-rows record-rows--print" aria-hidden="true">
          {rows.map((t, i) => (
            <div className="record-row" key={i}>
              <span className="record-topic">{t.topic}</span>
              <span className="record-value">{t.value}</span>
            </div>
          ))}
        </div>
        {totalPages > 1 && (
          <div className="pager no-print" aria-label="Agreement pages">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous terms"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft size={15} />
            </button>
            <span className="pager-label">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label="Next terms"
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}
      </section>

      {showInlineReadouts && (
        <div className="inline-translations">
          {(["a", "b"] as const)
            .filter((s) => languagesBySide[s] !== "en")
            .map((s) => (
              <ReadoutPanel
                key={`${s}-${languagesBySide[s]}`}
                text={text}
                initial={languagesBySide[s]}
                title={`Participant ${s.toUpperCase()}`}
                compact
              />
            ))}
        </div>
      )}

      <div className="confirm-pair">
        {(["a", "b"] as const).map((side) => (
          <label
            key={side}
            className={`confirm-card confirm-card--${side} ${checked[side] ? "is-checked" : ""}`}
          >
            <input
              type="checkbox"
              checked={checked[side]}
              onChange={(e) => onToggleCheck(side, e.target.checked)}
            />
            <span className="confirm-check-ui" aria-hidden="true">
              {checked[side] && <Check size={14} strokeWidth={2.6} />}
            </span>
            <span className="confirm-text">
              <strong>{side === "a" ? t.participantA : t.participantB}</strong>
              <small>{t.iAgree}</small>
            </span>
          </label>
        ))}
      </div>

      <div className="agreement-context no-print">
        {complete && <>
          <CoworkChecklist key={language} language={language} rows={rows} t={t} />
          <span className="dot-sep" aria-hidden="true">·</span>
        </>}
        <button type="button" className="text-action" onClick={onOpenListen}>
          <Volume2 size={15} strokeWidth={1.8} />
          {t.listenTranslate}
        </button>
        <span className="dot-sep" aria-hidden="true">·</span>
        <button type="button" className="text-action" onClick={copySummary}>
          {copied ? <Check size={15} strokeWidth={2} /> : <Copy size={15} strokeWidth={1.8} />}
          {copied ? t.copied : t.copyWording}
        </button>
        <span className="dot-sep" aria-hidden="true">·</span>
        <button type="button" className="text-action" onClick={onOpenDub}>
          <AudioLines size={15} strokeWidth={1.8} />
          {t.translateRecording}
        </button>
      </div>

      <div className="stage-footer no-print">
        <button type="button" className="btn btn--quiet" onClick={onEdit}>
          <ArrowLeft size={16} strokeWidth={1.8} />
          {t.editTerms}
        </button>

        {complete ? (
          <div className="footer-pair">
            <button type="button" className="btn btn--quiet" onClick={onReset}>
              <RotateCcw size={15} strokeWidth={1.8} />
              {t.newBtn}
            </button>
            <button
              type="button"
              className="btn btn--primary btn--agreed"
              onClick={() => window.print()}
            >
              <Printer size={17} strokeWidth={1.9} />
              {t.printPdf}
            </button>
          </div>
        ) : (
          <span className="footer-hint">{t.bothUnlock}</span>
        )}
      </div>
    </div>
  );
}
