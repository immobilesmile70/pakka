import { createHash } from "node:crypto";
import type { Row } from "./summary";

export type ReceiptChange = {
  version: number;
  by: "a" | "b" | "demo";
  topic: string;
  value: string;
  at: string;
};

export type ReceiptMeta = {
  id: string;
  version: number;
  mode: "blind-room-live" | "blind-room-sealed" | "single-device-demo";
  confirmedAt: string;
  confirmations: {
    a: string | null;
    b: string | null;
  };
  history: ReceiptChange[];
};

export const LEGAL_DISCLAIMER =
  "Informal agreement record created on PAKKA?. Not a legally certified contract, notarized deed, stamp-duty instrument, or verified electronic signature.";

export async function computeReceiptId(
  version: number,
  rows: Pick<Row, "topic" | "value">[],
  mode: ReceiptMeta["mode"],
  confirmedAt?: string,
): Promise<string> {
  const payload = JSON.stringify({
    v: version,
    mode,
    at: confirmedAt ?? "",
    terms: rows.map((r) => [r.topic.trim(), r.value.trim()]),
  });
  if (typeof globalThis.crypto?.subtle !== "undefined") {
    const buf = await globalThis.crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(payload),
    );
    const hex = Array.from(new Uint8Array(buf))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 10)
      .toUpperCase();
    return `PAKKA-${hex}`;
  }
  const hex = createHash("sha256")
    .update(payload)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
  return `PAKKA-${hex}`;
}

export function formatReceiptTimestamp(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    const ist = new Intl.DateTimeFormat("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
      timeZone: "Asia/Kolkata",
    }).format(d);
    const utc = d.toISOString().replace("T", " ").slice(0, 16) + " UTC";
    return `${ist} IST (${utc})`;
  } catch {
    return d.toISOString();
  }
}

export function buildBilingualReceiptText({
  receiptId,
  version,
  mode,
  confirmedAt,
  rows,
  translatedLabel,
  translatedText,
}: {
  receiptId: string;
  version: number;
  mode: ReceiptMeta["mode"];
  confirmedAt: string;
  rows: Row[];
  translatedLabel?: string;
  translatedText?: string;
}) {
  const modeLabel =
    mode === "blind-room-live"
      ? "Blind two-device room (live synced)"
      : mode === "blind-room-sealed"
        ? "Blind two-device room (encrypted sealed link)"
        : "Single-device demo mode";
  const lines = [
    `PAKKA? Agreement Record`,
    `Receipt ID: ${receiptId}`,
    `Version: v${version}`,
    `Mode: ${modeLabel}`,
    `Confirmed: ${formatReceiptTimestamp(confirmedAt)}`,
    ``,
    `Confirmed Terms (English canonical):`,
    ...rows.map((r, i) => `${i + 1}. ${r.topic} — ${r.value.trim()}`),
  ];
  if (translatedText && translatedLabel) {
    lines.push(
      ``,
      `Translated Copy (${translatedLabel} — machine-translated via Sarvam Mayura):`,
      translatedText,
    );
  }
  lines.push(``, `Disclaimer: ${LEGAL_DISCLAIMER}`);
  return lines.join("\n");
}
