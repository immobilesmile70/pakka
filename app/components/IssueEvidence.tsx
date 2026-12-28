"use client";

import { useEffect, useRef, useState } from "react";
import type { Language } from "../../lib/languages";
import type { Row } from "../../lib/summary";
import { UI } from "../../lib/ui";
import { EXTRA_UI } from "../../lib/ui-extra";
import { dialogUI } from "../../lib/dialog-ui";
import { message, post } from "../controls";

export function IssueEvidence({
  row,
  rows,
  wording,
  language,
}: {
  row: Row;
  rows: Row[];
  wording?: string;
  language: Language;
}) {
  const tx = EXTRA_UI[language];
  const t = UI[language];
  const d = dialogUI[language];
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const ctrl = useRef<AbortController | null>(null);
  useEffect(() => () => ctrl.current?.abort(), []);

  async function check() {
    const request = (ctrl.current = new AbortController());
    setBusy(true);
    try {
      const { topic, a, b } = row;
      const response = await post(
        "recheck",
        {
          topic,
          a,
          b,
          value: wording,
          siblings: rows
            .filter((item) => item !== row && item.value.trim())
            .map(({ topic, value }) => ({ topic, value })),
        },
        request.signal,
      );
      const data = await response.json();
      if (!request.signal.aborted)
        setResult(
          data.warning ||
            (data.source === "prism" ? d.looksClear : d.prismUnavailable),
        );
    } catch (error) {
      if (!request.signal.aborted) setResult(message(error));
    } finally {
      if (!request.signal.aborted) setBusy(false);
    }
  }

  return (
    <section className="issue-evidence">
      <h3>{row.topic}</h3>
      <p>
        <b>{t.participantA}</b> {row.a || t.notStated}
      </p>
      <p>
        <b>{t.participantB}</b> {row.b || t.notStated}
      </p>
      {row.explanation && <p>{row.explanation}</p>}
      {row.question && row.status !== "aligned" && (
        <p>
          <b>{row.question}</b>
        </p>
      )}
      {row.sourceExcerptA && row.sourceExcerptA !== row.a && (
        <p>
          <b>{t.participantA}</b> “{row.sourceExcerptA}”
        </p>
      )}
      {row.sourceExcerptB && row.sourceExcerptB !== row.b && (
        <p>
          <b>{t.participantB}</b> “{row.sourceExcerptB}”
        </p>
      )}
      {row.financialImpact && (
        <p>
          {tx.financialImpact} · {row.financialImpact.formula}
        </p>
      )}
      {wording && (
        <>
          <p>{wording}</p>
          <button
            type="button"
            className="text-action"
            disabled={busy}
            onClick={() => void check()}
          >
            {busy ? t.checkingTitle : tx.recheckBtn}
          </button>
          {result && <p role="status">{result}</p>}
        </>
      )}
    </section>
  );
}
