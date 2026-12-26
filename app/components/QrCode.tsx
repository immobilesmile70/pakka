"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

export function QrCode({
  value,
  size = 180,
  label = "Room invite QR code",
  fallbackBefore = "This link is too long for a QR code. Use",
  copyLinkLabel = "Copy link",
  fallbackAfter = "instead.",
}: {
  value: string;
  size?: number;
  label?: string;
  fallbackBefore?: string;
  copyLinkLabel?: string;
  fallbackAfter?: string;
}) {
  const [svg, setSvg] = useState("");
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    setFailed(false);
    setSvg("");
    if (!value || value.length > 2600) {
      setFailed(true);
      return;
    }
    QRCode.toString(value, {
      type: "svg",
      margin: 1,
      width: size,
      errorCorrectionLevel: "L",
      color: {
        dark: "#172a40",
        light: "#fdfbf6",
      },
    })
      .then((markup) => {
        if (active) setSvg(markup);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [value, size]);

  if (failed) {
    return (
      <p className="qr-fallback">
        {fallbackBefore} <strong>{copyLinkLabel}</strong> {fallbackAfter}
      </p>
    );
  }
  if (!svg) return null;

  return (
    <div
      className="qr-box"
      role="img"
      aria-label={label}
      style={{ width: size, height: size }}
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}
