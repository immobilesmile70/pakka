"use client";
import { useEffect, useRef, useState } from "react";
import { FilePlus2 } from "lucide-react";
import { message, post } from "./controls";
import type { Language } from "../lib/languages";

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
  const [result, show] = useState<Update>();
  const [error, fail] = useState("");
  const [busy, setBusy] = useState(false);
  const [attempt, retry] = useState(0);
  const clear = () => {
    fail("");
    setKey("");
    show(undefined);
    setBusy(false);
  };
  const start = async (data: FormData) => {
    clear();
    setBusy(true);
    try {
      const r = await (await post(path, data)).json();
      if (!r.ticket) throw new Error("Missing job reference.");
      show({ status: r.status });
      setKey(r.ticket);
    } catch (e) {
      fail(message(e));
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    let timer: number,
      tries = 0;
    const poll = async () => {
      try {
        const r: Update = await (
          await post(path + "/status", { ticket: key }, ctrl.signal)
        ).json();
        if (ctrl.signal.aborted) return;
        show(r);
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
          fail(message(e));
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
    <div role="status">
      {busy && (
        <p>
          {result?.status?.replaceAll("_", " ") || "Uploading"}{" "}
          {result?.progress}…
        </p>
      )}
      {(error || result?.error) && <p role="alert">{error || result?.error}</p>}
      {error && key && (
        <button
          onClick={() => {
            fail("");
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
export function Evidence({
  language,
  add,
}: {
  language: Language;
  add: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [file, select] = useState<File>();
  const { busy, start, result, indicator, clear } = useJob("document");
  const text = useRef<HTMLTextAreaElement>(null);
  const close = () => {
    clear();
    setOpen(false);
    select(undefined);
  };
  return (
    <>
      <button
        className="quiet"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <FilePlus2 />
        Document
      </button>
      {open && (
        <div className="attachment">
          <strong>Quotation or written agreement</strong>
          <p>PDF, JPG or PNG up to 4 MB. Choose the document language above.</p>
          {!result?.text && (
            <>
              <input
                aria-label="Document file"
                type="file"
                disabled={busy}
                accept="application/pdf,image/jpeg,image/png"
                onChange={(e) => select(e.target.files?.[0])}
              />
              <button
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
            </>
          )}
          {indicator}
          {result?.text && (
            <>
              <p>
                {result.status === "partially_completed"
                  ? "Some pages failed. "
                  : ""}
                {result.truncated
                  ? "Showing the first 30,000 characters. "
                  : ""}
                Check the extracted wording before adding it.
              </p>
              <textarea
                defaultValue={result.text}
                ref={text}
                aria-label="Document text"
              />
              <button
                onClick={() => {
                  if (text.current?.value.trim()) {
                    add("Document evidence:\n" + text.current.value);
                    close();
                  }
                }}
              >
                Add evidence
              </button>
            </>
          )}
          <button className="quiet" onClick={close}>
            {busy ? "Stop checking" : "Dismiss"}
          </button>
        </div>
      )}
    </>
  );
}
