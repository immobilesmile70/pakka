"use client";

import { motion } from "motion/react";
import { Globe } from "lucide-react";
import { LanguagePicker } from "../controls";
import type { Language } from "../../lib/languages";

export function StageHeader({
  onHome,
  language,
  onLanguageChange,
  languageLabel = "Site language",
  homeAria = "PAKKA? home",
  stepAria,
  showLanguage = true,
  stepLabel,
  stepIndex,
  stepTotal,
  rightSlot,
}: {
  onHome?: () => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  languageLabel?: string;
  homeAria?: string;
  stepAria?: (idx: number, total: number, label: string) => string;
  showLanguage?: boolean;
  stepLabel?: string;
  stepIndex?: number;
  stepTotal?: number;
  rightSlot?: React.ReactNode;
}) {
  return (
    <header className="topbar">
      {onHome ? (
        <button
          type="button"
          className="wordmark"
          onClick={onHome}
          aria-label={homeAria}
        >
          PAKKA<span className="wordmark-q">?</span>
        </button>
      ) : (
        <div className="wordmark">
          PAKKA<span className="wordmark-q">?</span>
        </div>
      )}

      {stepLabel &&
      typeof stepIndex === "number" &&
      typeof stepTotal === "number" ? (
        <div
          className="stage-indicator"
          role="group"
          aria-label={
            stepAria
              ? stepAria(stepIndex + 1, stepTotal, stepLabel)
              : `${stepIndex + 1} / ${stepTotal}: ${stepLabel}`
          }
        >
          <div className="stage-dots" aria-hidden="true">
            {Array.from({ length: stepTotal }, (_, i) => (
              <span
                key={i}
                className={
                  i < stepIndex
                    ? "dot done"
                    : i === stepIndex
                      ? "dot active"
                      : "dot"
                }
              >
                {i === stepIndex && (
                  <motion.span
                    className="current-step"
                    layoutId="current-step"
                    transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                  />
                )}
              </span>
            ))}
          </div>
          <span className="stage-label" aria-live="polite">
            {stepLabel}
          </span>
        </div>
      ) : (
        <div />
      )}

      <div className="topbar-right">
        {rightSlot}
        {showLanguage && (
          <LanguagePicker
            language={language}
            change={onLanguageChange}
            label={languageLabel}
            icon={<Globe size={15} strokeWidth={1.75} />}
            compact
            align="right"
          />
        )}
      </div>
    </header>
  );
}
