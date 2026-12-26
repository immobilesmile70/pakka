"use client";

import { useState } from "react";
import { ArrowRight, Play, Sparkles } from "lucide-react";
import {
  DEMO_SCENARIOS,
  type DemoScenario,
  type DemoScenarioId,
} from "../../lib/demo-scenarios";
import { LanguagePicker } from "../controls";
import type { Language } from "../../lib/languages";
import { UI } from "../../lib/ui";
import { EXTRA_UI } from "../../lib/ui-extra";
import { dialogUI } from "../../lib/dialog-ui";

export function DemoPicker({
  siteLanguage = "en",
  onRunLive,
  onViewSnapshot,
  onClose,
}: {
  siteLanguage?: Language;
  onRunLive: (payload: {
    scenarioId: DemoScenarioId;
    a: { text: string; language: Language };
    b: { text: string; language: Language };
  }) => void;
  onViewSnapshot: (scenario: DemoScenario) => void;
  onClose: () => void;
}) {
  const t = UI[siteLanguage];
  const tx = EXTRA_UI[siteLanguage];
  const d = dialogUI[siteLanguage];
  const [selectedId, setSelectedId] = useState<DemoScenarioId>("freelancer");
  const scenario =
    DEMO_SCENARIOS.find((s) => s.id === selectedId) ?? DEMO_SCENARIOS[0];

  const [drafts, setDrafts] = useState<
    Record<
      DemoScenarioId,
      { a: { text: string; language: Language }; b: { text: string; language: Language } }
    >
  >(() =>
    Object.fromEntries(
      DEMO_SCENARIOS.map((s) => [s.id, { a: { ...s.a }, b: { ...s.b } }]),
    ) as Record<
      DemoScenarioId,
      { a: { text: string; language: Language }; b: { text: string; language: Language } }
    >,
  );

  const current = drafts[selectedId];
  const isEdited =
    current.a.text.trim() !== scenario.a.text.trim() ||
    current.b.text.trim() !== scenario.b.text.trim() ||
    current.a.language !== scenario.a.language ||
    current.b.language !== scenario.b.language;

  const updateSide = (
    side: "a" | "b",
    patch: Partial<{ text: string; language: Language }>,
  ) => {
    setDrafts((old) => ({
      ...old,
      [selectedId]: {
        ...old[selectedId],
        [side]: { ...old[selectedId][side], ...patch },
      },
    }));
  };

  const valid =
    current.a.text.trim().length >= 2 && current.b.text.trim().length >= 2;

  return (
    <div className="demo-picker">
      <div className="demo-badge-row">
        <span className="mode-pill mode-pill--demo">
          {d.demoBadgeLine}
        </span>
      </div>

      <div className="demo-tabs" role="tablist" aria-label={d.sampleScenarios}>
        {DEMO_SCENARIOS.map((item) => {
          const localized = d.scenarios[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={item.id === selectedId}
              className={`demo-tab ${item.id === selectedId ? "is-active" : ""}`}
              onClick={() => setSelectedId(item.id)}
            >
              <span className="demo-tab-tag">{localized.tag}</span>
              <strong>{localized.title}</strong>
              <small>{localized.summary}</small>
            </button>
          );
        })}
      </div>

      <div className="ready-pair demo-pair">
        {(["a", "b"] as const).map((side) => (
          <div key={side} className={`ready-card ready-card--${side}`}>
            <div className="ready-card-head">
              <span className={`side-tag side-tag--${side}`}>
                {side === "a" ? t.participantA : t.participantB}
              </span>
              <LanguagePicker
                language={current[side].language}
                change={(language) => updateSide(side, { language })}
                label={d.demoLangLabel(side === "a" ? "A" : "B")}
                compact
              />
            </div>
            <textarea
              aria-label={d.demoInputLabel(side === "a" ? "A" : "B")}
              className="ready-textarea demo-textarea"
              lang={current[side].language}
              maxLength={12000}
              value={current[side].text}
              onChange={(e) => updateSide(side, { text: e.target.value })}
            />
          </div>
        ))}
      </div>

      <div className="demo-actions">
        <button type="button" className="btn btn--quiet" onClick={onClose}>
          {t.cancel}
        </button>

        <div className="demo-actions-right">
          {scenario.snapshot && !isEdited && (
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => onViewSnapshot(scenario)}
            >
              <Sparkles size={15} strokeWidth={1.9} />
              {d.instantPreview}
              <span className="micro-tag">{d.cachedTag}</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn--primary"
            disabled={!valid}
            onClick={() =>
              onRunLive({
                scenarioId: selectedId,
                a: current.a,
                b: current.b,
              })
            }
          >
            <Play size={15} strokeWidth={2} />
            {tx.runLiveAi}
            <ArrowRight size={15} strokeWidth={2} />
          </button>
        </div>
      </div>

      {scenario.snapshot && !isEdited && scenario.snapshotCapturedAt && (
        <p className="sheet-note demo-note">
          {d.instantPreviewNote(scenario.snapshotCapturedAt.slice(0, 10))}
        </p>
      )}
    </div>
  );
}
