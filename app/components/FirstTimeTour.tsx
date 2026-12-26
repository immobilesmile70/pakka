"use client";

import { useCallback, useEffect, useId, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Sparkles, X } from "lucide-react";

type TourVariant = "home" | "example" | "in-person" | "online";

const STORAGE_KEYS: Record<TourVariant, string> = {
  home: "pakka:tour-seen:v1",
  example: "pakka:tour-example-seen:v1",
  "in-person": "pakka:tour-inperson-seen:v1",
  online: "pakka:tour-online-seen:v1",
};

type TourStep = {
  selector: string;
  title: string;
  body: string;
};

const TOUR_STEPS: Record<TourVariant, TourStep[]> = {
  home: [
    {
      selector: ".home-actions .mode-choice:first-child",
      title: "In person",
      body: "Two people sharing one device? Start here and pass it back and forth to compare and agree.",
    },
    {
      selector: ".home-actions .mode-choice:nth-child(2)",
      title: "Online room",
      body: "On separate devices? Create a blind room with a QR code—neither side sees the other until both lock.",
    },
    {
      selector: ".topbar .dd-root",
      title: "11 languages",
      body: "Switch anytime between English and 10 Indian languages for voice, translation, and mediation.",
    },
    {
      selector: ".try-link",
      title: "Quick judge demo",
      body: "In a hurry? Tap here to jump straight into a real example agreement and try the mediator.",
    },
  ],
  example: [
    {
      selector: ".alternatives",
      title: "Two sides, one issue",
      body: "You’re viewing this as Participant A. Tap either side to propose it, or suggest a compromise below.",
    },
    {
      selector: ".guide .reply",
      title: "Speak or type",
      body: "Use voice or text to propose wording. You’ll always confirm before it’s sent to Participant B.",
    },
    {
      selector: ".guide-tools",
      title: "Tools & live mediator",
      body: "Listen aloud, check original statements, browse all terms, or start a live voice call with the mediator.",
    },
    {
      selector: ".presence",
      title: "Automated Participant B",
      body: "Just like a real online room, Participant B responds automatically—either accepting or sending a counteroffer.",
    },
  ],
  "in-person": [
    {
      selector: ".stage--capture .mic-btn",
      title: "Speak Participant A’s side",
      body: "Tap the mic to record, or attach an audio clip or supporting document below.",
    },
    {
      selector: ".stage--capture .transcript-area",
      title: "Type or refine",
      body: "Prefer typing? Enter or edit the exact terms here in any of the 11 supported languages.",
    },
    {
      selector: ".stage--capture .btn--primary",
      title: "Hand off to Participant B",
      body: "Next, pass the device to Participant B so both sides are compared together.",
    },
  ],
  online: [
    {
      selector: ".account .mic-btn",
      title: "Record privately",
      body: "Speak or upload only your own side. Neither participant sees the other until both lock.",
    },
    {
      selector: ".account .transcript-area",
      title: "Your exact words",
      body: "Write or edit freely—nothing is shared or locked until you review and confirm it.",
    },
    {
      selector: ".account .btn--primary",
      title: "Review & lock",
      body: "I’ll summarize your key points first so you can double-check before locking your account.",
    },
    {
      selector: ".account .guide-tools",
      title: "Invite & edit",
      body: "Share the room QR code with Participant B, switch language, or attach supporting documents.",
    },
  ],
};

type Rect = { x: number; y: number; w: number; h: number };

const ease = [0.22, 1, 0.36, 1] as const;

export function FirstTimeTour({
  active,
  variant = "home",
}: {
  active: boolean;
  variant?: TourVariant;
}) {
  const maskId = useId();
  const [mode, setMode] = useState<"hidden" | "invite" | "tour">("hidden");
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const [vp, setVp] = useState({ w: 1280, h: 800 });
  const steps = TOUR_STEPS[variant];
  const storageKey = STORAGE_KEYS[variant];

  useEffect(() => {
    setMode("hidden");
    setStep(0);
    if (!active) return;
    try {
      if (!window.localStorage.getItem(storageKey)) {
        const timer = window.setTimeout(() => setMode("invite"), 450);
        return () => clearTimeout(timer);
      }
    } catch {
      // localStorage unavailable
    }
  }, [active, storageKey]);

  const markSeen = useCallback(() => {
    try {
      window.localStorage.setItem(storageKey, "1");
    } catch {
      // ignore
    }
  }, [storageKey]);

  const dismiss = useCallback(() => {
    markSeen();
    setMode("hidden");
  }, [markSeen]);

  const startTour = useCallback(() => {
    setStep(0);
    setMode("tour");
  }, []);

  const next = useCallback(() => {
    if (step >= steps.length - 1) {
      dismiss();
    } else {
      setStep((s) => s + 1);
    }
  }, [step, steps.length, dismiss]);

  const measure = useCallback(() => {
    if (mode !== "tour") return;
    const current = steps[step];
    const el = current ? document.querySelector(current.selector) : null;
    setVp({ w: window.innerWidth, h: window.innerHeight });
    if (!el) {
      setRect(null);
      return;
    }
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    const r = el.getBoundingClientRect();
    const pad = 8;
    setRect({
      x: Math.max(4, r.left - pad),
      y: Math.max(4, r.top - pad),
      w: Math.min(window.innerWidth - 8, r.width + pad * 2),
      h: Math.min(window.innerHeight - 8, r.height + pad * 2),
    });
  }, [mode, step, steps]);

  useEffect(() => {
    if (mode !== "tour") return;
    measure();
    const onResize = () => measure();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") dismiss();
      else if (e.key === "ArrowRight" || e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("resize", onResize);
    window.addEventListener("scroll", onResize, true);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("resize", onResize);
      window.removeEventListener("scroll", onResize, true);
      window.removeEventListener("keydown", onKey);
    };
  }, [mode, measure, dismiss, next]);

  // Compute dialog placement & twirly curved SVG arrow geometry.
  const dialogW = Math.min(320, vp.w - 32);
  const dialogH = 148;
  const mobile = vp.w < 720;

  let dx = Math.max(16, (vp.w - dialogW) / 2);
  let dy = Math.max(64, (vp.h - dialogH) / 2);
  let arrowPath = "";
  let arrowHead = "";

  if (rect) {
    const targetCx = rect.x + rect.w / 2;
    const targetCy = rect.y + rect.h / 2;
    const placeRight = !mobile && rect.x + rect.w + dialogW + 76 < vp.w;
    const placeLeft = !mobile && !placeRight && rect.x - dialogW - 76 > 0;
    const placeBelow = rect.y + rect.h + dialogH + 64 < vp.h;

    if (placeRight) {
      dx = rect.x + rect.w + 68;
      dy = Math.min(Math.max(72, targetCy - dialogH / 2), vp.h - dialogH - 24);
      const sx = dx - 4;
      const sy = dy + dialogH * 0.48;
      const ex = rect.x + rect.w + 8;
      const ey = targetCy;
      const mx = (sx + ex) / 2;
      arrowPath = `M ${sx} ${sy} C ${mx + 12} ${sy - 36}, ${mx - 10} ${ey + 34}, ${ex} ${ey}`;
      arrowHead = `M ${ex + 10} ${ey - 7} L ${ex} ${ey} L ${ex + 11} ${ey + 6}`;
    } else if (placeLeft) {
      dx = rect.x - dialogW - 68;
      dy = Math.min(Math.max(72, targetCy - dialogH / 2), vp.h - dialogH - 24);
      const sx = dx + dialogW + 4;
      const sy = dy + dialogH * 0.48;
      const ex = rect.x - 8;
      const ey = targetCy;
      const mx = (sx + ex) / 2;
      arrowPath = `M ${sx} ${sy} C ${mx - 12} ${sy - 34}, ${mx + 10} ${ey + 32}, ${ex} ${ey}`;
      arrowHead = `M ${ex - 10} ${ey - 7} L ${ex} ${ey} L ${ex - 11} ${ey + 6}`;
    } else if (placeBelow) {
      dx = Math.min(Math.max(16, targetCx - dialogW / 2), vp.w - dialogW - 16);
      dy = rect.y + rect.h + 56;
      const sx = Math.min(Math.max(dx + 32, targetCx + 18), dx + dialogW - 32);
      const sy = dy - 4;
      const ex = targetCx;
      const ey = rect.y + rect.h + 8;
      const my = (sy + ey) / 2;
      arrowPath = `M ${sx} ${sy} C ${sx + 28} ${my + 8}, ${ex - 26} ${my - 8}, ${ex} ${ey}`;
      arrowHead = `M ${ex - 7} ${ey + 10} L ${ex} ${ey} L ${ex + 7} ${ey + 10}`;
    } else {
      dx = Math.min(Math.max(16, targetCx - dialogW / 2), vp.w - dialogW - 16);
      dy = Math.max(68, rect.y - dialogH - 56);
      const sx = Math.min(Math.max(dx + 32, targetCx - 18), dx + dialogW - 32);
      const sy = dy + dialogH + 4;
      const ex = targetCx;
      const ey = rect.y - 8;
      const my = (sy + ey) / 2;
      arrowPath = `M ${sx} ${sy} C ${sx - 28} ${my - 8}, ${ex + 26} ${my + 8}, ${ex} ${ey}`;
      arrowHead = `M ${ex - 7} ${ey - 10} L ${ex} ${ey} L ${ex + 7} ${ey - 10}`;
    }
  }

  return (
    <>
      {/* Subtle first-time visitor invitation box */}
      <AnimatePresence>
        {mode === "invite" && active && (
          <motion.aside
            className="tour-invite no-print"
            aria-label="Quick walkthrough invitation"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.28, ease }}
          >
            <div className="tour-invite-copy">
              <Sparkles size={15} strokeWidth={2} />
              <span>Want to see how this works?</span>
            </div>
            <div className="tour-invite-actions">
              <button
                type="button"
                className="text-action text-action--subtle"
                onClick={dismiss}
              >
                Skip
              </button>
              <button
                type="button"
                className="btn btn--primary btn--sm"
                onClick={startTour}
              >
                Show me
                <ArrowRight size={14} />
              </button>
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Spotlight walkthrough with blur + tint mask, twirly arrow, Skip corner button, and tap anywhere to advance */}
      <AnimatePresence>
        {mode === "tour" && active && (
          <motion.div
            className="tour-overlay no-print"
            role="dialog"
            aria-modal="true"
            aria-label={steps[step].title}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease }}
            onClick={next}
          >
            {/* Blurred + tinted backdrop with clear sharp cutout over focused target */}
            <svg className="tour-mask-svg" width="100%" height="100%" aria-hidden="true">
              <defs>
                <mask id={maskId}>
                  <rect x="0" y="0" width="100%" height="100%" fill="white" />
                  {rect && (
                    <rect
                      x={rect.x}
                      y={rect.y}
                      width={rect.w}
                      height={rect.h}
                      rx="16"
                      ry="16"
                      fill="black"
                    />
                  )}
                </mask>
              </defs>
            </svg>
            <div
              className="tour-backdrop"
              style={{
                maskImage: `url(#${maskId})`,
                WebkitMaskImage: `url(#${maskId})`,
              }}
              aria-hidden="true"
            />

            {rect && (
              <motion.div
                className="tour-ring"
                aria-hidden="true"
                initial={false}
                animate={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  height: rect.h,
                }}
                transition={{ type: "spring", stiffness: 320, damping: 32 }}
              />
            )}

            {/* Twirly hand-drawn arrow connecting dialog to focused target */}
            {arrowPath && (
              <svg
                className="tour-arrow"
                viewBox={`0 0 ${vp.w} ${vp.h}`}
                width={vp.w}
                height={vp.h}
                aria-hidden="true"
              >
                <motion.path
                  key={`line-${step}`}
                  d={arrowPath}
                  fill="none"
                  stroke="#fdfbf6"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 0.95 }}
                  transition={{ duration: 0.42, ease }}
                />
                <motion.path
                  key={`head-${step}`}
                  d={arrowHead}
                  fill="none"
                  stroke="#fdfbf6"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 0.95 }}
                  transition={{ duration: 0.2, delay: 0.26 }}
                />
              </svg>
            )}

            {/* Corner Skip button */}
            <button
              type="button"
              className="tour-skip"
              onClick={(e) => {
                e.stopPropagation();
                dismiss();
              }}
            >
              <X size={15} />
              Skip
            </button>

            {/* Focused step card */}
            <motion.div
              key={step}
              className="tour-card"
              style={{ left: dx, top: dy, width: dialogW }}
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.24, ease }}
            >
              <span className="tour-step-count">
                {step + 1} / {steps.length}
              </span>
              <h3>{steps[step].title}</h3>
              <p>{steps[step].body}</p>
              <span className="tour-tap-hint">
                {step >= steps.length - 1
                  ? "Tap anywhere to finish"
                  : "Tap anywhere to continue"}
              </span>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
