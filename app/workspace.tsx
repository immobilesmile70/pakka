"use client";
import { useState, useRef } from "react";
import {
  ArrowRight,
  ArrowLeft,
  CircleHelp,
  FileText,
  Plus,
  Printer,
  SquareCheckBig,
  CheckCheck,
  X,
  Sparkles,
  RotateCcw,
  ChevronRight,
  LoaderCircle,
  LockKeyhole,
} from "lucide-react";
import { LanguagePicker, Recorder, Readout, message, post } from "./controls";
import type { Comparison } from "../lib/compare";
import type { Language } from "../lib/languages";
import { issues, summary, type Row } from "../lib/summary";
import { Evidence } from "./jobs";
import { Dub, Mediator } from "./optional";

const sides = ["a", "b"] as const;
type Side = (typeof sides)[number];
type Person = { language: Language; text: string };
const blank: Record<Side, Person> = {
  a: { language: "en", text: "" },
  b: { language: "en", text: "" },
};
const sample: Record<Side, Person> = {
  a: {
    text: "I’ll deliver 20 wooden chairs on Friday for ₹5,000. Delivery is included.",
    language: "en",
  },
  b: {
    text: "I’m buying 20 wooden chairs for ₹6,000. They should arrive on Friday.",
    language: "en",
  },
};
const steps = ["Your versions", "Review terms", "Confirm"];
export default function Workspace({ configured }: { configured: boolean }) {
  const [people, setPeople] = useState(blank);
  const [step, go] = useState(0);
  const [result, setResult] = useState<Comparison>();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, fail] = useState("");
  const [checked, setChecked] = useState({ a: false, b: false });
  const [reviewed, ack] = useState(false);
  const [speaker, setSpeaker] = useState<Language>("en");
  const help = useRef<HTMLDialogElement>(null);
  const reset = useRef<HTMLDialogElement>(null);
  const change = (side: Side, fields: Partial<Person>) =>
    setPeople((old) => ({ ...old, [side]: { ...old[side], ...fields } }));
  const append = (side: Side, text: string) =>
    setPeople((old) => ({
      ...old,
      [side]: {
        ...old[side],
        text: [old[side].text, text].filter(Boolean).join("\n"),
      },
    }));
  function advance(next: number) {
    go(next);
    fail("");
    setChecked({ a: false, b: false });
    window.scrollTo(0, 0);
  }
  async function compare() {
    setBusy(true);
    fail("");
    try {
      const data: Comparison = await (await post("compare", people)).json();
      setResult(data);
      setRows(
        data.terms.map((t) => ({
          ...t,
          value: t.status === "aligned" && t.a && t.b ? t.a : "",
        })),
      );
      ack(!data.flags.length);
      setSpeaker(people.a.language);
      advance(1);
    } catch (e) {
      fail(message(e));
    } finally {
      setBusy(false);
    }
  }
  const edit = (i: number, value: string) =>
    setRows((old) => old.map((r, j) => (j === i ? { ...r, value } : r)));
  const missing = rows.filter((r) => !r.value.trim()).length;
  const complete = checked.a && checked.b;
  const originalIssues = issues(
    rows.slice(0, result?.terms.length).map((t) => ({
      ...t,
      value: t.status === "aligned" && t.a && t.b ? t.a : "",
    })),
  );
  return (
    <>
      <header>
        <div className="bar">
          <div className="brand">
            <CheckCheck />
            PAKKA<span>?</span>
          </div>
          <nav aria-label="Progress">
            {steps.map((label, i) => (
              <div
                key={label}
                aria-current={step === i ? "step" : undefined}
                className={step >= i ? "active" : ""}
              >
                <b>{step > i ? "✓" : i + 1}</b>
                {label}
                {i < 2 && <ChevronRight />}
              </div>
            ))}
          </nav>
          <button className="quiet" onClick={() => help.current?.showModal()}>
            <CircleHelp />
            How it works
          </button>
        </div>
      </header>
      <main>
        {step === 0 && (
          <>
            <div className="intro">
              <h1>
                Are we on the <em>same page?</em>
              </h1>
              <p>
                Share both sides of a deal. Find the differences before you
                agree.
              </p>
            </div>
            <fieldset disabled={busy}>
              <div className="pair">
                {sides.map((side) => (
                  <section className={"person " + side} key={side}>
                    <div className="row">
                      <h2>
                        <b>{side.toUpperCase()}</b>Participant{" "}
                        {side.toUpperCase()}
                      </h2>
                      <LanguagePicker
                        language={people[side].language}
                        change={(language) => change(side, { language })}
                        label={
                          "Participant " + side.toUpperCase() + " language"
                        }
                      />
                    </div>
                    <textarea
                      aria-label={
                        "Participant " + side.toUpperCase() + " submission"
                      }
                      lang={people[side].language}
                      maxLength={12000}
                      placeholder={
                        side === "a"
                          ? "What did you agree to? Include the price, dates and what’s included."
                          : "Describe the deal in your own words. What are you expecting?"
                      }
                      value={people[side].text}
                      onChange={(e) => change(side, { text: e.target.value })}
                    />
                    <div className="tools">
                      <Recorder
                        language={people[side].language}
                        onText={(text) => append(side, text)}
                      />
                      <Evidence
                        language={people[side].language}
                        add={(text) => append(side, text)}
                      />
                    </div>
                    <small>
                      {people[side].text.length > 12000
                        ? "Shorten this submission to 12,000 characters."
                        : "Record up to 29 seconds or upload a short clip."}
                    </small>
                  </section>
                ))}
              </div>
              <div className="row bottom">
                {sides.every((id) => !people[id].text) ? (
                  <button className="quiet" onClick={() => setPeople(sample)}>
                    <Sparkles />
                    Try an example
                  </button>
                ) : (
                  <button
                    className="quiet"
                    onClick={() => reset.current?.showModal()}
                  >
                    <RotateCcw />
                    Clear both
                  </button>
                )}
                <button
                  className="primary"
                  disabled={
                    busy ||
                    sides.some(
                      (id) =>
                        people[id].text.trim().length < 2 ||
                        people[id].text.length > 12000,
                    )
                  }
                  onClick={compare}
                >
                  {busy ? (
                    <>
                      <LoaderCircle className="spin" />
                      Comparing terms…
                    </>
                  ) : (
                    <>
                      Compare versions <ArrowRight />
                    </>
                  )}
                </button>
              </div>
            </fieldset>
            {error && <p role="alert">{error}</p>}
          </>
        )}
        {step === 1 && result && (
          <>
            <button className="quiet" onClick={() => advance(0)}>
              <ArrowLeft />
              Edit submissions
            </button>
            <h1>Review the terms</h1>
            <p>
              Check every row against the original versions. Enter the wording
              you both accept in English.
            </p>
            <details>
              <summary>Original versions</summary>
              {sides.map((s) => (
                <p key={s}>
                  <strong>{s.toUpperCase()}</strong> {people[s].text}
                </p>
              ))}
            </details>
            <div className="review">
              <strong>Independent review</strong>
              {!result.flags.length ? (
                " · No extraction issues flagged."
              ) : (
                <>
                  {result.flags.map((f, i) => (
                    <p key={i}>
                      <b>
                        {f.kind} · {f.topic}
                      </b>{" "}
                      {f.detail}
                    </p>
                  ))}
                  <label>
                    <input
                      type="checkbox"
                      checked={reviewed}
                      onChange={(e) => ack(e.target.checked)}
                    />{" "}
                    I’ve checked these flags and corrected the terms where
                    needed.
                  </label>
                </>
              )}
            </div>
            {originalIssues && (
              <div
                className={
                  people.a.language === people.b.language ? "" : "pair"
                }
              >
                <Readout
                  text={originalIssues}
                  initial={people.a.language}
                  title="Differences and questions"
                />
                {people.a.language !== people.b.language && (
                  <Readout
                    text={originalIssues}
                    initial={people.b.language}
                    title="Participant B’s questions"
                  />
                )}
              </div>
            )}
            {missing > 0 && (
              <Mediator configured={configured} issues={issues(rows)} />
            )}
            <div className="row">
              <h2>{missing ? missing + " to resolve" : "Ready for review"}</h2>
              <div className="actions">
                Dictation{" "}
                <LanguagePicker
                  label="Dictation language"
                  language={speaker}
                  change={setSpeaker}
                />
              </div>
            </div>
            {rows.map((term, i) => (
              <section className="term" key={i}>
                <div className="row">
                  <h2>{term.topic}</h2>
                  <strong className={term.status}>{term.status}</strong>
                </div>
                {i < result.terms.length && (
                  <div className="pair">
                    <p>
                      <b>A</b> {term.a || "Not stated"}
                    </p>
                    <p>
                      <b>B</b> {term.b || "Not stated"}
                    </p>
                  </div>
                )}
                <div className="actions">
                  {term.status !== "aligned" &&
                    sides.map(
                      (s) =>
                        term[s] && (
                          <button
                            key={s}
                            className="quiet"
                            onClick={() => edit(i, term[s])}
                          >
                            Use {s.toUpperCase()}
                          </button>
                        ),
                    )}
                  {i >= result.terms.length && (
                    <button
                      onClick={() => setRows(rows.filter((_, j) => j !== i))}
                    >
                      Remove extra term
                    </button>
                  )}
                </div>
                <div className="row">
                  <input
                    aria-label={"Agreed " + term.topic}
                    maxLength={300}
                    value={term.value}
                    placeholder="Agreed wording"
                    onChange={(e) => edit(i, e.target.value)}
                  />
                  <Recorder
                    language={speaker}
                    dictate
                    onText={(value) => edit(i, value)}
                  />
                </div>
              </section>
            ))}
            <div className="row bottom">
              <button
                disabled={rows.length >= 16}
                onClick={() =>
                  setRows([
                    ...rows,
                    {
                      topic: "Additional term",
                      value: "",
                      a: "",
                      b: "",
                      status: "unclear",
                      confidence: 0,
                      question: "What else do you agree to?",
                    },
                  ])
                }
              >
                <Plus />
                Add term
              </button>
              <button
                className="primary"
                disabled={!!missing || !reviewed}
                onClick={() => advance(2)}
              >
                Review summary
                <ArrowRight />
              </button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <button className="quiet" onClick={() => advance(1)}>
              <ArrowLeft />
              Edit terms and reset confirmations
            </button>
            <h1>{complete ? "It’s pakka." : "Confirm together"}</h1>
            <p>
              {complete
                ? "Both participants confirmed this wording on this device."
                : "Pass the device to each participant to review the same terms."}
            </p>
            <section className="final">
              <h2>
                <FileText />
                Shared wording
              </h2>
              {rows.map((t, i) => (
                <p key={i}>
                  <b>{t.topic}</b> {t.value}
                </p>
              ))}
            </section>
            <div className="pair">
              {sides.map((s) => (
                <div key={s}>
                  <Readout
                    text={summary(rows)}
                    title={"Participant " + s.toUpperCase()}
                    initial={people[s].language}
                  />
                  <label className="confirm">
                    <input
                      type="checkbox"
                      checked={checked[s]}
                      onChange={(e) =>
                        setChecked({ ...checked, [s]: e.target.checked })
                      }
                    />{" "}
                    I’m participant {s.toUpperCase()} and I agree to the shared
                    wording.
                  </label>
                </div>
              ))}
            </div>
            {complete && (
              <div className="row bottom">
                <button onClick={() => reset.current?.showModal()}>
                  New agreement
                </button>
                <button className="primary" onClick={() => window.print()}>
                  <Printer />
                  Print or save PDF
                </button>
              </div>
            )}
          </>
        )}
        <Dub />
        {step === 0 && (
          <p className="privacy">
            <LockKeyhole />
            Only share material you have permission to process. AI features send
            your input to Sarvam.
          </p>
        )}
      </main>
      <dialog ref={help}>
        <button
          className="close"
          aria-label="Close"
          onClick={() => help.current?.close()}
        >
          <X />
        </button>
        <h2>
          <SquareCheckBig />
          How it works
        </h2>
        <ol>
          <li>
            On one device, each person chooses a language and adds their
            understanding of the deal.
          </li>
          <li>
            Compare the terms, check the independent review and correct any
            mistakes together.
          </li>
          <li>
            Read or listen to each summary. Both participants confirm before
            printing a copy.
          </li>
        </ol>
        <p>
          AI can make mistakes. Check names, numbers and dates against the
          originals. This is a shared record, without identity checks or
          electronic signatures. Reloading the page clears the draft.
        </p>
      </dialog>
      <dialog ref={reset}>
        <h2>Clear this agreement?</h2>
        <p>All entries and corrections will be lost.</p>
        <div className="row">
          <button onClick={() => reset.current?.close()}>Cancel</button>
          <button className="primary" onClick={() => window.location.reload()}>
            Clear and restart
          </button>
        </div>
      </dialog>
    </>
  );
}
