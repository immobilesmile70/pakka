"use client";

import { ChevronDown, Languages } from "lucide-react";
import { languages, languageIds, type Language } from "../lib/languages";

export async function post(path: string, body: unknown, signal?: AbortSignal) {
  const response = await fetch("/api/" + path, {
    method: "POST",
    ...(body instanceof FormData
      ? { body }
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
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
  className = "",
}: {
  language: Language;
  change: (id: Language) => void;
  label: string;
  icon?: React.ReactNode;
  compact?: boolean;
  className?: string;
}) {
  return (
    <label className={`picker ${compact ? "picker--compact" : ""} ${className}`}>
      {icon ?? <Languages size={15} strokeWidth={1.75} />}
      <select
        aria-label={label}
        value={language}
        lang={language}
        onChange={(e) => change(e.target.value as Language)}
      >
        {languageIds.map((id) => (
          <option key={id} value={id} lang={id}>
            {languages[id]}
          </option>
        ))}
      </select>
      <ChevronDown size={13} strokeWidth={2} className="picker-caret" aria-hidden="true" />
    </label>
  );
}
