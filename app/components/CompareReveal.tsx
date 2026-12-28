"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Calculator,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Info,
  MinusCircle,
  Phone,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { Comparison } from "../../lib/compare";
import type { Language } from "../../lib/languages";
import type { Row } from "../../lib/summary";
import type { UIStrings } from "../../lib/ui";
import type { ExtraUI } from "../../lib/ui-extra";
import { dialogUI } from "../../lib/dialog-ui";

const ease = [0.22, 1, 0.36, 1] as const;

function statusMeta(status: Row["status"], t: UIStrings, tx: ExtraUI) {
  switch (status) {
    case "aligned":
      return {
        label: t.aligned,
        cls: "aligned",
        icon: <Check size={13} strokeWidth={2.4} />,
      };
    case "conflicting":
      return {
        label: t.conflict,
        cls: "conflicting",
        icon: <AlertCircle size={13} strokeWidth={2.2} />,
      };
    case "missing":
      return {
        label: tx.missing,
        cls: "missing",
        icon: <MinusCircle size={13} strokeWidth={2.1} />,
      };
    case "ambiguous":
      return {
        label: tx.ambiguous,
        cls: "ambiguous",
        icon: <HelpCircle size={13} strokeWidth={2.1} />,
      };
    case "needs_confirmation":
      return {
        label: tx.needsConfirmation,
        cls: "unclear",
        icon: <ShieldCheck size={13} strokeWidth={2.1} />,
      };
  }
}

export function CompareReveal({
  rows,
  flags,
  meta,
  reviewed,
  version,
  modeLabel,
  isSnapshot,
  snapshotDate,
  siteLanguage = "en",
  t,
  tx,
  onBack,
  onResolve,
  onConfirm,
  onOpenDetails,
  onOpenListen,
  onOpenMediator,
  onRerunLive,
  onSelectIssue,
}: {
  rows: Row[];
  flags: Comparison["flags"];
  meta?: Comparison["meta"];
  reviewed: boolean;
  version: number;
  modeLabel?: string;
  isSnapshot?: boolean;
  snapshotDate?: string;
  siteLanguage?: Language;
  t: UIStrings;
  tx: ExtraUI;
  onBack: () => void;
  onResolve: () => void;
  onConfirm: () => void;
  onOpenDetails: () => void;
  onOpenMediator?: () => void;
  onOpenListen: () => void;
  onRerunLive?: () => void;
  onSelectIssue?: (index: number) => void;
}) {
  const d = dialogUI[siteLanguage];
  const [page, setPage] = useState(0);
  const [compact, setCompact] = useState(false);
  const [expandedIndex, setExpandedIndex] = useState<number | null>(null);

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
  const start = safePage * pageSize;
  const visible = rows.slice(start, start + pageSize);

  const agreedCount = rows.filter((r) => r.value.trim()).length;
  const openCount = rows.filter((r) => !r.value.trim()).length;
  const needsFlagReview = flags.length > 0 && !reviewed;
  const headline = t.revealHeadline(agreedCount, openCount);
  const degraded =
    meta && (meta.auditStatus === "unavailable" || meta.prismStatus === "unavailable");

  return (
    <div className="stage stage--reveal">
      <div className="stage-top-copy">
        {(modeLabel || isSnapshot) && (
          <div className="reveal-badges">
            {modeLabel && (
              <span className="mode-pill">
                {modeLabel} · v{version}
              </span>
            )}
            {isSnapshot && (
              <span className="mode-pill mode-pill--snapshot">
                <Sparkles size={12} />
                {tx.snapshotBadge}
                {snapshotDate ? ` (${snapshotDate.slice(0, 10)})` : ""}
              </span>
            )}
            {isSnapshot && onRerunLive && (
              <button
                type="button"
                className="text-action"
                onClick={onRerunLive}
              >
                {tx.runLiveAi}
              </button>
            )}
          </div>
        )}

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
          {degraded && (
            <span className="flag-pill flag-pill--warn" role="status">
              <AlertTriangle size={14} />
              {meta?.auditStatus === "unavailable" && meta?.prismStatus === "unavailable"
                ? d.auditUnavailableBoth
                : meta?.auditStatus === "unavailable"
                  ? d.auditUnavailable
                  : d.prismUnavailable}
            </span>
          )}
          {openCount > 0 && onOpenMediator && (
            <button
              type="button"
              className="text-action mediator-trigger"
              onClick={onOpenMediator}
            >
              <Phone size={15} /> {t.talkMediator}
            </button>
          )}
          <div className="reveal-utility">
            <button type="button" className="text-action" onClick={onOpenListen}>
              <Volume2 size={15} strokeWidth={1.8} />
              {t.listen}
            </button>
            <span className="dot-sep" aria-hidden="true">
              ·
            </span>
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
            const absIndex = start + idx;
            const metaInfo = statusMeta(row.status, t, tx);
            const resolvedManually = row.status !== "aligned" && !!row.value.trim();
            const isExpanded = expandedIndex === absIndex;
            const hasDetail =
              row.status !== "aligned" ||
              !!row.financialImpact ||
              !!row.reviewFlag ||
              !!row.sourceExcerptA ||
              !!row.sourceExcerptB;
            return (
              <motion.li
                key={`${safePage}-${row.topic}-${absIndex}`}
                className={`compare-row compare-row--${resolvedManually ? "aligned" : metaInfo.cls} ${isExpanded ? "is-expanded" : ""}`}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: idx * 0.045, ease }}
              >
                <div className="term-name">
                  <button
                    type="button"
                    className="term-expand-btn"
                    aria-expanded={isExpanded}
                    onClick={() =>
                      setExpandedIndex(isExpanded ? null : absIndex)
                    }
                    disabled={!hasDetail}
                  >
                    <span>{row.topic}</span>
                    {hasDetail &&
                      (isExpanded ? (
                        <ChevronUp size={13} strokeWidth={2} />
                      ) : (
                        <ChevronDown size={13} strokeWidth={2} />
                      ))}
                  </button>
                  {resolvedManually && (
                    <small className="agreed-result">{row.value}</small>
                  )}
                  {!resolvedManually && row.financialImpact?.amountDiff !== undefined && (
                    <small className="impact-chip">
                      <Calculator size={11} strokeWidth={2.2} />
                      {row.financialImpact.formula}
                    </small>
                  )}
                </div>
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
                  <span
                    className={`status-mark status-mark--${resolvedManually ? "resolved" : metaInfo.cls}`}
                  >
                    {resolvedManually ? (
                      <>
                        <Check size={13} strokeWidth={2.4} />
                        {t.resolved}
                      </>
                    ) : (
                      <>
                        {metaInfo.icon}
                        {metaInfo.label}
                      </>
                    )}
                  </span>
                </div>

                {isExpanded && (
                  <div className="row-insight">
                    <div className="row-insight-grid">
                      <div>
                        <strong className="insight-label">{tx.whyFlagged}</strong>
                        <p>{row.explanation}</p>
                        {row.status !== "aligned" && row.question && (
                          <p className="insight-question">
                            <strong>{row.question}</strong>
                          </p>
                        )}
                        {row.financialImpact && (
                          <p className="insight-math">
                            <Calculator size={13} strokeWidth={2} />
                            <span>
                              <strong>{tx.financialImpact}:</strong>{" "}
                              {row.financialImpact.summary} (
                              <code>{row.financialImpact.formula}</code>)
                            </span>
                          </p>
                        )}
                        {row.reviewFlag && (
                          <p className="insight-flag">
                            <AlertTriangle size={13} strokeWidth={2} />
                            <span>
                              <strong>{d.independentAudit(row.reviewFlag.severity)}</strong>{" "}
                              {row.reviewFlag.detail}
                            </span>
                          </p>
                        )}
                      </div>
                      {(row.sourceExcerptA || row.sourceExcerptB) && (
                        <div>
                          <strong className="insight-label">{tx.sourceExcerpts}</strong>
                          {row.sourceExcerptA && (
                            <p className="excerpt-line excerpt-line--a">
                              <b>A</b> “{row.sourceExcerptA}”
                            </p>
                          )}
                          {row.sourceExcerptB && (
                            <p className="excerpt-line excerpt-line--b">
                              <b>B</b> “{row.sourceExcerptB}”
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="row-insight-foot">
                      <span className="insight-source">
                        {d.checkLabel(row.decisionSource)}
                        {row.confidence > 0
                          ? ` · ${Math.round(row.confidence * 100)}%`
                          : ""}
                      </span>
                      {onSelectIssue && (
                        <button
                          type="button"
                          className="text-action"
                          onClick={() => onSelectIssue(absIndex)}
                        >
                          {resolvedManually ? t.edit : d.resolveThisTerm}
                          <ArrowRight size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </motion.li>
            );
          })}
        </ul>

        {totalPages > 1 && (
          <div className="pager" aria-label={d.comparisonPages}>
            <button
              type="button"
              className="icon-btn"
              aria-label={d.previousTerms}
              disabled={safePage === 0}
              onClick={() => {
                setExpandedIndex(null);
                setPage((p) => Math.max(0, p - 1));
              }}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="pager-label">
              {safePage + 1} / {totalPages}
            </span>
            <button
              type="button"
              className="icon-btn"
              aria-label={d.nextTerms}
              disabled={safePage >= totalPages - 1}
              onClick={() => {
                setExpandedIndex(null);
                setPage((p) => Math.min(totalPages - 1, p + 1));
              }}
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
