"use client";

import { Globe } from "lucide-react";
import { LanguagePicker } from "../controls";
import type { Language } from "../../lib/languages";

export function StageHeader({
  onHome,
  language,
  onLanguageChange,
  languageLabel = "Preferred language",
  showLanguage = true,
  stepLabel,
  stepIndex,
  stepTotal,
  rightSlot,
}: {
  onHome?: () => void;
  language?: Language;
  onLanguageChange?: (lang: Language) => void;
  languageLabel?: string;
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
          aria-label="PAKKA? home"
        >
          PAKKA<span className="wordmark-q">?</span>
        </button>
      ) : (
        <div className="wordmark">
          PAKKA<span className="wordmark-q">?</span>
        </div>
      )}

      {stepLabel && typeof stepIndex === "number" && typeof stepTotal === "number" ? (
        <div className="stage-indicator" aria-label={`Step ${stepIndex + 1} of ${stepTotal}: ${stepLabel}`}>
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
              />
            ))}
          </div>
          <span className="stage-label">{stepLabel}</span>
        </div>
      ) : (
        <div />
      )}

      <div className="topbar-right">
        {rightSlot}
        {showLanguage && language && onLanguageChange && (
          <LanguagePicker
            language={language}
            change={onLanguageChange}
            label={languageLabel}
            icon={<Globe size={15} strokeWidth={1.75} />}
            compact
          />
        )}
      </div>
    </header>
  );
}
