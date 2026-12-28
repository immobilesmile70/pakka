"use client";

import { useEffect, useState } from "react";
import { Lightbulb, X } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { UI } from "../../lib/ui";
import type { Language } from "../../lib/languages";

const seen = new Set<string>();
const idleMs = 12_000;

function alreadyShown(key: string) {
  if (seen.has(key)) return true;
  try {
    return localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

export function IdleHint({
  step,
  language,
  children,
}: {
  step: string;
  language: Language;
  children: string;
}) {
  const key = "pakka:hint:v1:" + step;
  const [visible, setVisible] = useState("");
  const reduced = useReducedMotion();

  useEffect(() => {
    setVisible("");
    if (alreadyShown(key)) return;
    let timer: number;
    const restart = (event?: Event) => {
      if (event instanceof KeyboardEvent && event.key === "Tab") return;
      window.clearTimeout(timer);
      setVisible("");
      if (document.hidden || alreadyShown(key)) return;
      timer = window.setTimeout(() => {
        if (alreadyShown(key) || document.hidden) return;
        // Only count a visible tip. Never interrupt a dialog, menu or recording.
        const host = document.querySelector("dialog[open]") ?? document;
        if (
          !host.querySelector('[data-hint-step="' + step + '"]') ||
          host.querySelector(
            '[role="listbox"], .is-recording, .mic-btn:disabled, .tour-overlay, .reply .spin, .reply [aria-pressed="true"]',
          )
        ) {
          restart();
          return;
        }
        seen.add(key);
        try {
          localStorage.setItem(key, "1");
        } catch {
          /* In-memory fallback. */
        }
        setVisible(key);
      }, idleMs);
    };
    const events = [
      "keydown",
      "input",
      "click",
      "visibilitychange",
      "wheel",
      "touchmove",
    ];
    restart();
    for (const event of events) document.addEventListener(event, restart, true);
    return () => {
      window.clearTimeout(timer);
      for (const event of events)
        document.removeEventListener(event, restart, true);
    };
  }, [key, step]);

  return (
    <div data-hint-step={step} className="hint-slot no-print">
      {visible === key && (
        <motion.aside
          className="idle-hint"
          initial={reduced ? false : { opacity: 0, y: -5 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.18 }}
        >
          <Lightbulb size={17} aria-hidden />
          <span role="status">{children}</span>
          <button
            type="button"
            className="icon-btn"
            aria-label={UI[language].close}
            onClick={() => setVisible("")}
          >
            <X size={16} />
          </button>
        </motion.aside>
      )}
    </div>
  );
}
