"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  Info,
  Volume2,
  Phone,
} from "lucide-react";
import type { Comparison } from "../../lib/compare";
import type { Row } from "../../lib/summary";
import type { UIStrings } from "../../lib/ui";

const ease = [0.22, 1, 0.36, 1] as const;

function statusMeta(status: Row["status"], t: UIStrings) {
  if (status === "aligned")
    return { label: t.aligned, icon: <Check size={13} strokeWidth={2.4} /> };
  if (status === "conflicting")
    return { label: t.conflict, icon: <AlertCircle size={13} strokeWidth={2.2} /> };
  return { label: t.unclear, icon: <HelpCircle size={13} strokeWidth={2.1} /> };
}

export function CompareReveal({
  rows,
  flags,
  reviewed,
  t,
  onBack,
  onResolve,
  onConfirm,
  onOpenDetails,
  onOpenListen,
  onOpenMediator,
}: {
  rows: Row[];
  flags: Comparison["flags"];
  reviewed: boolean;
  t: UIStrings;
  onBack: () => void;
  onResolve: () => void;
  onConfirm: () => void;
  onOpenDetails: () => void;
  onOpenMediator?: () => void;
  onOpenListen: () => void;
}) {
  const [page, setPage] = useState(0);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const pageSize = compact ? 3 : 5;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visible = rows.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const agreedCount = rows.filter((r) => r.value.trim()).length;
  const openCount = rows.filter((r) => !r.value.trim()).length;
  const needsFlagReview = flags.length > 0 && !reviewed;
  const headline = t.revealHeadline(agreedCount, openCount);

  return (
    <div className="stage stage--reveal">
      <div className="stage-top-copy">
        <motion.h1
          className="stage-title stage-title--reveal"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease }}
        >
          {headline}
        </motion.h1>

        <div className="reveal-meta">
          {flags.length > 0 && (
            <button
              type="button"
              className={`flag-pill ${reviewed ? "is-checked" : ""}`}
              onClick={onOpenDetails}
            >
              <Info size={14} strokeWidth={1.9} />
              {reviewed
                ? t.reviewNotesChecked(flags.length)
                : t.reviewNotesToCheck(flags.length)}
            </button>
          )}
          {openCount > 0 && onOpenMediator && (
            <button type="button" className="text-action mediator-trigger" onClick={onOpenMediator}>
              <Phone size={15} /> {t.talkMediator}
            </button>
          )}
          <div className="reveal-utility">
            <button type="button" className="text-action" onClick={onOpenListen}>
              <Volume2 size={15} strokeWidth={1.8} />
              {t.listen}
            </button>
            <span className="dot-sep" aria-hidden="true">·</span>
            <button type="button" className="text-action" onClick={onOpenDetails}>
              {t.details}
            </button>
          </div>
        </div>
      </div>

      <div className="compare-sheet">
        <div className="compare-cols" aria-hidden="true">
          <span>{t.termCol}</span>
          <span className="col-a">{t.participantA}</span>
          <span className="col-b">{t.participantB}</span>
          <span className="col-status">{t.statusCol}</span>
        </div>

        <ul className="compare-list">
          {visible.map((row, idx) => {
            const meta = statusMeta(row.status, t);
            const resolvedManually = row.status !== "aligned" && !!row.value.trim();
            return (
              <motion.li
                key={`${safePage}-${row.topic}-${idx}`}
                className={`compare-row compare-row--${resolvedManually ? "aligned" : row.status}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.045, ease }}
              >
                <div className="term-name">{row.topic}{resolvedManually && <small className="agreed-result">{row.value}</small>}</div>
                <motion.div
                  className="term-side term-side--a"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: idx * 0.045 + 0.04, ease }}
                >
                  <span className="mobile-side-label">A</span>
                  <span>{row.a || t.notStated}</span>
                </motion.div>
                <motion.div
                  className="term-side term-side--b"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: idx * 0.045 + 0.04, ease }}
                >
                  <span className="mobile-side-label">B</span>
                  <span>{row.b || t.notStated}</span>
                </motion.div>
                <div className="term-status">
                  <span className={`status-mark status-mark--${resolvedManually ? "resolved" : row.status}`}>
                    {resolvedManually ? (
                      <>
                        <Check size={13} strokeWidth={2.4} />
                        {t.resolved}
                      </>
                    ) : (
                      <>
                        {meta.icon}
                        {meta.label}
                      </>
                    )}
                  </span>
                </div>
              </motion.li>
            );
          })}
        </ul>

        {totalPages > 1 && (
          <div className="pager" aria-label="Comparison pages">
            <button
              type="button"
              className="icon-btn"
              aria-label="Previous terms"
              disabled={safePage === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
            >
              <ChevronLeft size={16} />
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
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      <div className="stage-footer">
        <button type="button" className="btn btn--quiet" onClick={onBack}>
          <ArrowLeft size={16} strokeWidth={1.8} />
          {t.editVersions}
        </button>

        {openCount > 0 || needsFlagReview ? (
          <button type="button" className="btn btn--primary" onClick={onResolve}>
            {openCount > 0 ? t.resolveDiffs : t.checkNotes}
            <ArrowRight size={17} strokeWidth={1.9} />
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={onConfirm}>
            {t.reviewConfirm}
            <ArrowRight size={17} strokeWidth={1.9} />
          </button>
        )}
      </div>
    </div>
  );
}
