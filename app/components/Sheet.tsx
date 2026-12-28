"use client";

import { useEffect, useId, useRef } from "react";
import { X } from "lucide-react";

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  children,
  wide = false,
  closeLabel = "Close",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
  closeLabel?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const headingId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
        dialog.querySelector<HTMLElement>(".sheet-body")?.scrollTo(0, 0);
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={wide ? "sheet sheet--wide" : "sheet"}
      aria-labelledby={open ? headingId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      {open && (
        <div className="sheet-inner">
          <div className="sheet-head">
            <div>
              <h2 id={headingId}>{title}</h2>
              {subtitle && <p className="sheet-sub">{subtitle}</p>}
            </div>
            <button
              type="button"
              className="icon-btn"
              aria-label={closeLabel}
              onClick={onClose}
            >
              <X size={18} strokeWidth={1.8} />
            </button>
          </div>
          <div className="sheet-body">{children}</div>
        </div>
      )}
    </dialog>
  );
}
