"use client";
import {guideUI} from "../../lib/guide-ui";
import {dialogUI} from "../../lib/dialog-ui";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft,
  AudioLines,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  LockKeyhole,
  Printer,
  RotateCcw,
  Volume2,
} from "lucide-react";
import { languages, type Language } from "../../lib/languages";
import { summary, type Row } from "../../lib/summary";
import type { UIStrings } from "../../lib/ui";
import type { ExtraUI } from "../../lib/ui-extra";
import {
  buildBilingualReceiptText,
  computeReceiptId,
  formatReceiptTimestamp,
  type ReceiptChange,
  type ReceiptMeta,
} from "../../lib/receipt";
import { ReadoutPanel } from "./ReadoutPanel";
import { CoworkChecklist } from "./CoworkChecklist";

const ease = [0.22, 1, 0.36, 1] as const;

export function AgreementStage({
  rows,
  snapshot,
  language,
  languagesBySide,
  checked,
  confirmationTimes,
  version,
  mode,
  roomId,
  myRole,
  history,
  sources,
  t,
  tx,
  onToggleCheck,
  onEdit,
  onReset,
  onOpenListen,
  onOpenDub,
}: {
  rows: Row[];
  snapshot?:boolean;
  language: Language;
  languagesBySide: { a: Language; b: Language };
  checked: { a: boolean; b: boolean };
  confirmationTimes?: { a: string | null; b: string | null };
  version: number;
  mode: ReceiptMeta["mode"];
  roomId?: string;
  myRole?: "a" | "b"; // set only in blind-room-live where each seat confirms its own side
  history?: ReceiptChange[];
  sources?: { a: { text: string; language: Language }; b: { text: string; language: Language } };
  t: UIStrings;
  tx: ExtraUI;
  onToggleCheck: (side: "a" | "b", value: boolean) => void;
  onEdit: () => void;
  onReset: () => void;
  onOpenListen: () => void;
  onOpenDub: () => void;
}) {
  const d = dialogUI[language];
  const [copied, setCopied] = useState(false);
  const [page, setPage] = useState(0);
  const [compact, setCompact] = useState(false);
  const [receiptId, setReceiptId] = useState("");
  const [confirmedAt, setConfirmedAt] = useState("");

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 720px)");
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  const complete = checked.a && checked.b;
  const text = summary(rows);

  useEffect(() => {
    if (complete && !confirmedAt) {
      const latest = [confirmationTimes?.a, confirmationTimes?.b]
        .filter((x): x is string => !!x)
        .sort()
        .at(-1);
      setConfirmedAt(latest || new Date().toISOString());
    } else if (!complete && confirmedAt) {
      setConfirmedAt("");
    }
  }, [complete, confirmationTimes?.a, confirmationTimes?.b, confirmedAt]);

  useEffect(() => {
    let active = true;
    computeReceiptId(version, rows, mode, complete ? confirmedAt : undefined).then(
      (id) => {
        if (active) setReceiptId(id);
      },
    );
    return () => {
      active = false;
    };
  }, [version, rows, mode, complete, confirmedAt]);

  const showInlineReadouts =
    languagesBySide.a !== "en" || languagesBySide.b !== "en";
  const pageSize = compact ? (showInlineReadouts ? 2 : 3) : 4;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages - 1);
  const visibleRows = rows.slice(
    safePage * pageSize,
    safePage * pageSize + pageSize,
  );

  const modeBadge =
    mode === "blind-room-live"
      ? `${tx.blindRoomBadge}${roomId ? ` · ${roomId}` : ""}`
      : mode === "blind-room-sealed"
        ? `${tx.sealedLinkBadge}${roomId ? ` · ${roomId}` : ""}`
        : !snapshot?guideUI[language].person:tx.demoModeBadge;

  async function copySummary() {
    try {
      const fullText = complete
        ? buildBilingualReceiptText({
            receiptId: receiptId || "PENDING",
            version,
            mode,
            confirmedAt: confirmedAt || new Date().toISOString(),
            rows,
          })
        : text;
      await navigator.clipboard.writeText(fullText);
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
        <div className="agreement-meta-pills">
          <span className="mode-pill">
            {mode !== "single-device-demo" && <LockKeyhole size={11} />}
            {modeBadge}
          </span>
          <span className="mode-pill">
            {tx.version} v{version}
            {receiptId ? ` · ${receiptId}` : ""}
          </span>
        </div>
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
          {complete
            ? `${myRole ? t.participantA+" + "+t.participantB+" · "+t.stepConfirmed : t.pakkaSub}${confirmedAt ? ` · ${formatReceiptTimestamp(confirmedAt)}` : ""}`
            : t.confirmSub}
        </p>
      </div>

      <section className="record-sheet" aria-label={d.sharedWordingLabel}>
        <div className="print-receipt-header" aria-hidden="true">
          <strong>{d.agreementRecordTitle}</strong>
          <span>
            {tx.receiptId}: {receiptId} · {tx.version}: v{version} · {modeBadge}
          </span>
          {confirmedAt && (
            <span>
              {tx.confirmedAt}: {formatReceiptTimestamp(confirmedAt)}
            </span>
          )}
        </div>

        <div className="record-rows record-rows--screen">
          {visibleRows.map((item, i) => (
            <div className="record-row" key={`${safePage}-${i}`}>
              <span className="record-topic">{item.topic}</span>
              <span className="record-value">{item.value}</span>
            </div>
          ))}
        </div>
        <div className="record-rows record-rows--print" aria-hidden="true">
          {rows.map((item, i) => (
            <div className="record-row" key={i}>
              <span className="record-topic">{item.topic}</span>
              <span className="record-value">{item.value}</span>
            </div>
          ))}
        </div>

        {totalPages > 1 && (
          <div className="pager no-print" aria-label={d.agreementPages}>
            <button
              type="button"
              className="icon-btn"
              aria-label={d.previousTerms}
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
              aria-label={d.nextTerms}
              disabled={safePage >= totalPages - 1}
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            >
              <ChevronRight size={15} />
            </button>
          </div>
        )}

        <div className="print-receipt-footer" aria-hidden="true">
          <p>
            <strong>{t.participantA}:</strong>{" "}
            {checked.a
              ? `${d.confirmedStatus}${confirmationTimes?.a ? ` · ${formatReceiptTimestamp(confirmationTimes.a)}` : ""}`
              : d.pendingStatus}{" "}
            ({languages[languagesBySide.a]})
          </p>
          <p>
            <strong>{t.participantB}:</strong>{" "}
            {checked.b
              ? `${d.confirmedStatus}${confirmationTimes?.b ? ` · ${formatReceiptTimestamp(confirmationTimes.b)}` : ""}`
              : d.pendingStatus}{" "}
            ({languages[languagesBySide.b]})
          </p>
          {history && history.length > 0 && (
            <p className="print-history">
              <strong>{tx.changeHistory}:</strong>{" "}
              {history
                .slice(-6)
                .map((h) => `v${h.version} ${h.topic} (${h.by.toUpperCase()})`)
                .join(" · ")}
            </p>
          )}
          {sources && (
            <div className="print-evidence">
              <strong>{tx.evidenceSummary}:</strong>
              <p>A ({languages[sources.a.language]}): {sources.a.text.slice(0, 600)}</p>
              <p>B ({languages[sources.b.language]}): {sources.b.text.slice(0, 600)}</p>
            </div>
          )}
          <p className="print-disclaimer">{tx.legalDisclaimer}</p>
        </div>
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
                siteLanguage={language}
                title={s === "a" ? t.participantA : t.participantB}
                compact
              />
            ))}
        </div>
      )}

      <div className="confirm-pair">
        {(["a", "b"] as const).map((side) => {
          const lockedByRole = !!myRole && myRole !== side;
          return (
            <label
              key={side}
              className={`confirm-card confirm-card--${side} ${checked[side] ? "is-checked" : ""} ${lockedByRole ? "is-remote" : ""}`}
            >
              <input
                type="checkbox"
                checked={checked[side]}
                disabled={lockedByRole}
                onChange={(e) => onToggleCheck(side, e.target.checked)}
              />
              <span className="confirm-check-ui" aria-hidden="true">
                {checked[side] && <Check size={14} strokeWidth={2.6} />}
              </span>
              <span className="confirm-text">
                <strong>
                  {side === "a" ? t.participantA : t.participantB}
                  {myRole === side ? d.youSuffix : ""}
                </strong>
                <small>
                  {lockedByRole
                    ? checked[side]
                      ? d.confirmedVersion(version)
                      : d.waitingConfirmVersion(version)
                    : `${t.iAgree} (v${version})`}
                </small>
              </span>
            </label>
          );
        })}
      </div>

      <p className="receipt-disclaimer no-print">{tx.legalDisclaimer}</p>

      <div className="agreement-context no-print">
        {complete && (
          <>
            <CoworkChecklist
              key={language}
              language={language}
              rows={rows}
              t={t}
            />
            <span className="dot-sep" aria-hidden="true">
              ·
            </span>
          </>
        )}
        <button type="button" className="text-action" onClick={onOpenListen}>
          <Volume2 size={15} strokeWidth={1.8} />
          {t.listenTranslate}
        </button>
        <span className="dot-sep" aria-hidden="true">
          ·
        </span>
        <button type="button" className="text-action" onClick={copySummary}>
          {copied ? (
            <Check size={15} strokeWidth={2} />
          ) : (
            <Copy size={15} strokeWidth={1.8} />
          )}
          {copied ? t.copied : t.copyWording}
        </button>
        <span className="dot-sep" aria-hidden="true">
          ·
        </span>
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
