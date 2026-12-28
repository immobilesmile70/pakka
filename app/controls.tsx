"use client";

import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Languages } from "lucide-react";
import { languages, languageIds, type Language } from "../lib/languages";

const DEVICE_KEY = "pakka:device-id";

export function deviceHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    let id = window.localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{8,80}$/.test(id)) {
      id =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem(DEVICE_KEY, id);
    }
    return { "X-Pakka-Device": id };
  } catch {
    return {};
  }
}

export async function post(path: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    headers:
      body instanceof FormData
        ? deviceHeaders()
        : { "Content-Type": "application/json", ...deviceHeaders() },
    ...(body instanceof FormData ? { body } : { body: JSON.stringify(body) }),
    signal,
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => ({}))).error ||
        "Request failed. Please retry.",
    );
  return response;
}

export function message(e: unknown) {
  return e instanceof Error ? e.message : "Please try again.";
}

export function LanguagePicker({
  language,
  change,
  label,
  icon,
  compact = false,
  align = "right",
  className = "",
}: {
  language: Language;
  change: (id: Language) => void;
  label: string;
  icon?: React.ReactNode;
  compact?: boolean;
  align?: "left" | "right";
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(() =>
    Math.max(0, languageIds.indexOf(language)),
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  useEffect(() => {
    if (!open) return;
    setActiveIndex(Math.max(0, languageIds.indexOf(language)));
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [open, language]);

  useEffect(() => {
    if (open) document.getElementById(listId + "-" + activeIndex)?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open, listId]);

  function select(id: Language) {
    change(id);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "Enter" || e.key === " ") {
      if (!open) {
        e.preventDefault();
        setOpen(true);
        return;
      }
    }
    if (!open) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % languageIds.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i - 1 + languageIds.length) % languageIds.length);
    } else if (e.key === "Home") {
      e.preventDefault();
      setActiveIndex(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setActiveIndex(languageIds.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(languageIds[activeIndex]);
    }
  }

  return (
    <div
      ref={rootRef}
      className={`dd-root ${className}`}
    >
      <button
        ref={triggerRef}
        type="button"
        className={`picker ${compact ? "picker--compact" : ""} ${open ? "is-open" : ""}`}
        aria-label={label}
        aria-describedby={open ? listId + "-" + activeIndex : undefined}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={handleTriggerKey}
        onBlur={(e) => { if (!rootRef.current?.contains(e.relatedTarget)) setOpen(false); }}
      >
        {icon ?? <Languages size={15} strokeWidth={1.75} />}
        <span className="picker-value" lang={language}>
          {languages[language]}
        </span>
        <motion.span
          className="picker-caret-wrap"
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ type: "spring", stiffness: 460, damping: 30 }}
          aria-hidden="true"
        >
          <ChevronDown size={13} strokeWidth={2.1} />
        </motion.span>
      </button>

      <AnimatePresence>
        {open && (
          <motion.ul
            id={listId}
            role="listbox"
            aria-label={label}
            className={`dd-menu ${align === "left" ? "dd-menu--left" : "dd-menu--right"}`}
            initial={{ opacity: 0, y: -6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.97, transition: { duration: 0.12 } }}
            transition={{ type: "spring", stiffness: 520, damping: 32, mass: 0.6 }}
          >
            {languageIds.map((id, idx) => {
              const selected = id === language;
              const active = idx === activeIndex;
              return (
                <li
                  key={id}
                  id={listId + "-" + idx}
                  onMouseDown={e => e.preventDefault()}
                  role="option"
                  aria-selected={selected}
                  className={`dd-option ${selected ? "is-selected" : ""} ${active ? "is-active" : ""}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => select(id)}
                >
                  <span lang={id}>{languages[id]}</span>
                  {selected && (
                    <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                  )}
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
