"use client";

import { useState } from "react";
import { ListChecks, LoaderCircle } from "lucide-react";
import type { Language } from "../../lib/languages";
import type { Row } from "../../lib/summary";
import type { UIStrings } from "../../lib/ui";
import { dialogUI } from "../../lib/dialog-ui";
import type { createChecklist } from "../../lib/cowork";
import { post } from "../controls";
import { Sheet } from "./Sheet";

type Task = Awaited<ReturnType<typeof createChecklist>>["tasks"][number];

export function CoworkChecklist({
  rows,
  language,
  t,
}: {
  rows: Row[];
  language: Language;
  t: UIStrings;
}) {
  const [open, setOpen] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [done, setDone] = useState<number[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">(
    "idle",
  );

  async function generate() {
    setState("loading");
    try {
      const response = await post("cowork", {
        confirmed: true,
        language,
        terms: rows.map(({ topic, value }) => ({ topic, value })),
      });
      const plan: Awaited<ReturnType<typeof createChecklist>> =
        await response.json();
      setTasks(plan.tasks);
      setState("ready");
    } catch {
      setState("error");
    }
  }

  return (
    <>
      <button
        type="button"
        className="text-action"
        onClick={() => setOpen(true)}
      >
        <ListChecks size={16} /> {t.checklist}
      </button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={t.checklist}
        subtitle={dialogUI[language].coworkSubtitle}
        closeLabel={t.close}
      >
        {state === "ready" ? (
          <>
            <span className="sheet-note" role="status">
              {done.length} / {tasks.length}
            </span>
            <ul className="cowork-list" lang={language}>
              {tasks.map(({ action, source }, index) => {
                const term = rows[source - 1];
                return (
                  <li key={index}>
                    <label>
                      <input
                        type="checkbox"
                        checked={done.includes(index)}
                        onChange={(event) => {
                          const checked = event.target.checked;
                          setDone((previous) =>
                            checked
                              ? [...previous, index]
                              : previous.filter((item) => item !== index),
                          );
                        }}
                      />
                      <span>
                        {action}
                        <small>
                          {term.topic} · {term.value}
                        </small>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <>
            <p className="sheet-copy">{t.checklistIntro}</p>
            {state === "error" && (
              <p className="sheet-note" role="alert">
                {t.checklistError}
              </p>
            )}
            <button
              type="button"
              className="btn btn--primary"
              disabled={state === "loading"}
              aria-busy={state === "loading"}
              onClick={generate}
            >
              {state === "loading" ? (
                <LoaderCircle className="cowork-spinner" size={16} />
              ) : (
                <ListChecks size={16} />
              )}
              {state === "error" ? t.retry : t.createChecklist}
            </button>
          </>
        )}
      </Sheet>
    </>
  );
}
