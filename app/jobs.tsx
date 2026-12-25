"use client";

import { useEffect, useRef, useState } from "react";
import { LoaderCircle, Upload } from "lucide-react";
import { message, post } from "./controls";
import { languages, type Language } from "../lib/languages";

type Update = {
  status: string;
  progress?: string;
  text?: string;
  truncated?: boolean;
  url?: string;
  error?: string;
};

export function useJob(path: string) {
  const [key, setKey] = useState("");
  const [result, setResult] = useState<Update>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);

  const clear = () => {
    setError("");
    setKey("");
    setResult(undefined);
    setBusy(false);
  };

  const start = async (data: FormData) => {
    clear();
    setBusy(true);
    try {
      const r = await (await post(path, data)).json();
      if (!r.ticket) throw new Error("Missing job reference.");
      setResult({ status: r.status });
      setKey(r.ticket);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    let timer: number;
    let tries = 0;
    const poll = async () => {
      try {
        const r: Update = await (
          await post(path + "/status", { ticket: key }, ctrl.signal)
        ).json();
        if (ctrl.signal.aborted) return;
        setResult(r);
        if (r.text || r.url || r.error) {
          setBusy(false);
          setKey("");
          return;
        }
        if (++tries > 90)
          throw new Error("Still processing. Check again shortly.");
        timer = window.setTimeout(poll, 4000);
      } catch (e) {
        if (!ctrl.signal.aborted) {
          setError(message(e));
          setBusy(false);
        }
      }
    };
    timer = window.setTimeout(poll, 2500);
    return () => {
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [key, path, attempt]);

  const indicator = (
    <div role="status" className="job-status">
      {busy && (
        <p className="job-progress">
          <LoaderCircle className="spin" size={15} strokeWidth={1.8} />
          <span>
            {result?.status?.replaceAll("_", " ") || "Uploading"}
            {result?.progress ? ` · ${result.progress}` : "…"}
          </span>
        </p>
      )}
      {(error || result?.error) && (
        <p className="inline-error" role="alert">
          {error || result?.error}
        </p>
      )}
      {error && key && (
        <button
          type="button"
          className="btn btn--chip"
          onClick={() => {
            setError("");
            setBusy(true);
            retry((n) => n + 1);
          }}
        >
          Check again
        </button>
      )}
    </div>
  );

  return { result, indicator, busy, start, clear };
}

export function EvidencePanel({
  language,
  onAdd,
  onClose,
}: {
  language: Language;
  onAdd: (value: string) => void;
  onClose: () => void;
}) {
  const [file, setFile] = useState<File>();
  const { busy, start, result, indicator, clear } = useJob("document");
  const textRef = useRef<HTMLTextAreaElement>(null);

  const dismiss = () => {
    clear();
    setFile(undefined);
    onClose();
  };

  return (
    <div className="evidence-panel">
      <p className="sheet-copy">
        Upload a quotation or written agreement (PDF, JPG, or PNG up to 4 MB).
        Reading in <strong lang={language}>{languages[language]}</strong>.
        Change language on the capture screen if needed.
      </p>

      {!result?.text && (
        <div className="file-drop">
          <label className="file-label">
            <Upload size={18} strokeWidth={1.7} />
            <span>{file ? file.name : "Choose PDF, JPG, or PNG"}</span>
            <input
              aria-label="Document file"
              type="file"
              disabled={busy}
              accept="application/pdf,image/jpeg,image/png"
              onChange={(e) => setFile(e.target.files?.[0])}
            />
          </label>
          <div className="sheet-actions">
            <button type="button" className="btn btn--quiet" onClick={dismiss}>
              {busy ? "Stop checking" : "Cancel"}
            </button>
            <button
              type="button"
              className="btn btn--primary"
              disabled={!file || busy}
              onClick={() => {
                if (file) {
                  const body = new FormData();
                  body.set("file", file);
                  body.set("language", language);
                  void start(body);
                }
              }}
            >
              Read document
            </button>
          </div>
        </div>
      )}

      {indicator}

      {result?.text && (
        <div className="evidence-review">
          <p className="sheet-note">
            {result.status === "partially_completed"
              ? "Some pages failed. "
              : ""}
            {result.truncated ? "Showing the first 30,000 characters. " : ""}
            Review and fix any OCR mistakes before adding this to your side.
          </p>
          <textarea
            className="transcript-area transcript-area--sheet"
            defaultValue={result.text}
            ref={textRef}
            aria-label="Document text"
            rows={7}
          />
          <div className="sheet-actions">
            <button type="button" className="btn btn--quiet" onClick={dismiss}>
              Discard
            </button>
            <button
              type="button"
              className="btn btn--primary"
              onClick={() => {
                if (textRef.current?.value.trim()) {
                  onAdd("Document evidence:\n" + textRef.current.value.trim());
                  dismiss();
                }
              }}
            >
              Add evidence
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
