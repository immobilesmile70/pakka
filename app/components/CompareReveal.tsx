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
} from "lucide-react";
import type { Comparison } from "../../lib/compare";
import type { Row } from "../../lib/summary";

const ease = [0.22, 1, 0.36, 1] as const;

function statusMeta(status: Row["status"]) {
  if (status === "aligned")
    return { label: "Aligned", icon: <Check size={13} strokeWidth={2.4} /> };
  if (status === "conflicting")
    return { label: "Conflict", icon: <AlertCircle size={13} strokeWidth={2.2} /> };
  return { label: "Unclear", icon: <HelpCircle size={13} strokeWidth={2.1} /> };
}

function buildHeadline(rows: Row[]) {
  const agreedCount = rows.filter((r) => r.status === "aligned").length;
  const openCount = rows.filter((r) => !r.value.trim()).length;
  if (openCount === 0) {
    return agreedCount === 1
      ? "You agree on 1 thing."
      : `You agree on all ${agreedCount} things.`;
  }
  const needPhrase =
    openCount === 1
      ? "1 needs clarification."
      : `${openCount} need clarification.`;
  if (agreedCount === 0) return needPhrase.replace("needs", "thing needs").replace("need", "things need");
  const agreePhrase =
    agreedCount === 1
      ? "You agree on 1 thing."
      : `You agree on ${agreedCount} things.`;
  return `${agreePhrase} ${needPhrase}`;
}

export function CompareReveal({
  rows,
  flags,
  reviewed,
  onBack,
  onResolve,
  onConfirm,
  onOpenDetails,
  onOpenListen,
}: {
  rows: Row[];
  flags: Comparison["flags"];
  reviewed: boolean;
  onBack: () => void;
  onResolve: () => void;
  onConfirm: () => void;
  onOpenDetails: () => void;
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

  const openCount = rows.filter((r) => !r.value.trim()).length;
  const needsFlagReview = flags.length > 0 && !reviewed;
  const headline = buildHeadline(rows);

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
                ? `${flags.length} review ${flags.length === 1 ? "note" : "notes"} checked`
                : `${flags.length} independent review ${flags.length === 1 ? "note" : "notes"} to check`}
            </button>
          )}
          <div className="reveal-utility">
            <button type="button" className="text-action" onClick={onOpenListen}>
              <Volume2 size={15} strokeWidth={1.8} />
              Listen
            </button>
            <span className="dot-sep" aria-hidden="true">·</span>
            <button type="button" className="text-action" onClick={onOpenDetails}>
              Details
            </button>
          </div>
        </div>
      </div>

      <div className="compare-sheet">
        <div className="compare-cols" aria-hidden="true">
          <span>Term</span>
          <span className="col-a">Participant A</span>
          <span className="col-b">Participant B</span>
          <span className="col-status">Status</span>
        </div>

        <ul className="compare-list">
          {visible.map((row, idx) => {
            const meta = statusMeta(row.status);
            const resolvedManually = row.status !== "aligned" && !!row.value.trim();
            return (
              <motion.li
                key={`${safePage}-${row.topic}-${idx}`}
                className={`compare-row compare-row--${resolvedManually ? "aligned" : row.status}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.045, ease }}
              >
                <div className="term-name">{row.topic}</div>
                <motion.div
                  className="term-side term-side--a"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: idx * 0.045 + 0.04, ease }}
                >
                  <span className="mobile-side-label">A</span>
                  <span>{row.a || "Not stated"}</span>
                </motion.div>
                <motion.div
                  className="term-side term-side--b"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.34, delay: idx * 0.045 + 0.04, ease }}
                >
                  <span className="mobile-side-label">B</span>
                  <span>{row.b || "Not stated"}</span>
                </motion.div>
                <div className="term-status">
                  <span className={`status-mark status-mark--${resolvedManually ? "resolved" : row.status}`}>
                    {resolvedManually ? (
                      <>
                        <Check size={13} strokeWidth={2.4} />
                        Resolved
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
          Edit versions
        </button>

        {openCount > 0 || needsFlagReview ? (
          <button type="button" className="btn btn--primary" onClick={onResolve}>
            {openCount > 0 ? "Resolve differences" : "Check review notes"}
            <ArrowRight size={17} strokeWidth={1.9} />
          </button>
        ) : (
          <button type="button" className="btn btn--primary" onClick={onConfirm}>
            Review &amp; confirm
            <ArrowRight size={17} strokeWidth={1.9} />
          </button>
        )}
      </div>
    </div>
  );
}
