"use client";
import { useEffect, useRef } from "react";

export type Moment =
  | "waiting"
  | "waiting_remote"
  | "incoming"
  | "drafting"
  | "listening"
  | "thinking"
  | "speaking"
  | "applying"
  | "resolved"
  | "reconnecting"
  | "error";

type Rig = {
  sep: number;
  breathAmp: number;
  breathRate: number;
  swirlAmp: number;
  swirlRate: number;
  agree: number;
  alpha: number;
};

function rigFor(state: Moment): Rig {
  switch (state) {
    case "listening":
      return { sep: 17, breathAmp: 0.05, breathRate: 2.2, swirlAmp: 0.2, swirlRate: 1.9, agree: 0, alpha: 1 };
    case "thinking":
      return { sep: 15, breathAmp: 0.04, breathRate: 2.1, swirlAmp: 0.22, swirlRate: 2.2, agree: 0, alpha: 1 };
    case "speaking":
      return { sep: 17, breathAmp: 0.055, breathRate: 4.4, swirlAmp: 0.16, swirlRate: 2.1, agree: 0, alpha: 1 };
    case "drafting":
      return { sep: 13, breathAmp: 0.032, breathRate: 1.5, swirlAmp: 0.11, swirlRate: 1.1, agree: 0.18, alpha: 1 };
    case "applying":
      return { sep: 10, breathAmp: 0.035, breathRate: 2.4, swirlAmp: 0.14, swirlRate: 1.8, agree: 0.45, alpha: 1 };
    case "waiting_remote":
      // Slow, calm, organic breathing while waiting on the other participant.
      return { sep: 16, breathAmp: 0.045, breathRate: 0.92, swirlAmp: 0.06, swirlRate: 0.65, agree: 0, alpha: 0.94 };
    case "incoming":
      // Poised, clear focal balance awaiting the user's decision.
      return { sep: 14, breathAmp: 0.025, breathRate: 1.1, swirlAmp: 0.08, swirlRate: 0.72, agree: 0.16, alpha: 1 };
    case "resolved":
      // Harmonious sage convergence on mutual agreement.
      return { sep: 6, breathAmp: 0.03, breathRate: 1.15, swirlAmp: 0.05, swirlRate: 0.75, agree: 1, alpha: 1 };
    case "reconnecting":
      return { sep: 21, breathAmp: 0.028, breathRate: 1.05, swirlAmp: 0.05, swirlRate: 0.6, agree: 0, alpha: 0.68 };
    case "error":
      return { sep: 22, breathAmp: 0, breathRate: 0, swirlAmp: 0.04, swirlRate: 0, agree: 0, alpha: 0.85 };
    default:
      return { sep: 19, breathAmp: 0.018, breathRate: 0.85, swirlAmp: 0.04, swirlRate: 0.55, agree: 0, alpha: 0.98 };
  }
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mixRgb = (a: [number, number, number], b: [number, number, number], t: number) =>
  `${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))}`;

export function Presence({
  state = "waiting",
  amplitudeRef,
}: {
  state?: Moment;
  amplitudeRef?: React.RefObject<number>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef<Rig>(rigFor(state));
  const stateRef = useRef<Moment>(state);
  const drawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    stateRef.current = state;
    targetRef.current = rigFor(state);
    drawStaticRef.current?.();
  }, [state]);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!ctx) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const cur: Rig = { ...targetRef.current };
    let frame = 0;
    let phase = 0;
    let lastTs = 0;
    let disposed = false;

    const draw = (r: Rig, t: number, amp: number) => {
      const scale = 1 + amp * 0.16 + Math.sin(t * r.breathRate) * r.breathAmp;
      ctx.setTransform(3, 0, 0, 3, 270, 150);
      ctx.clearRect(-90, -50, 180, 100);
      ctx.globalAlpha = Math.max(0.2, Math.min(1, r.alpha));
      ctx.scale(scale, scale);

      for (const side of [-1, 1] as const) {
        const x = side * r.sep;
        const baseInk: [number, number, number] = side < 0 ? [44, 91, 126] : [183, 116, 26];
        const baseWash: [number, number, number] = side < 0 ? [113, 157, 190] : [239, 184, 104];
        const sageInk: [number, number, number] = [53, 89, 67];
        const sageWash: [number, number, number] = [82, 124, 99];
        const ink = mixRgb(baseInk, sageInk, r.agree);
        const wash = mixRgb(baseWash, sageWash, r.agree);

        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(side * (0.24 + r.swirlAmp * Math.sin(t * r.swirlRate)));
        const g = ctx.createRadialGradient(-x * 0.6, 0, 1, 0, 0, 43);
        g.addColorStop(0, `rgba(${wash},.62)`);
        g.addColorStop(1, `rgba(${wash},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(-44, -44, 88, 88);

        for (let i = 0; i < 11; i++) {
          ctx.rotate(side * (0.051 + 0.022 * (r.swirlAmp / 0.18) * Math.cos(t * Math.max(0.4, r.swirlRate) + i * 0.16)));
          ctx.beginPath();
          ctx.ellipse(0, 0, 35 - i * 0.24, 22 + i * 0.64, 0, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(${ink},${i === 0 ? 0.8 : 0.22})`;
          ctx.lineWidth = i === 0 ? 1 : 0.65;
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const drawStatic = () => {
      if (disposed || !mq.matches) return;
      Object.assign(cur, targetRef.current);
      draw(cur, 0, 0);
    };
    drawStaticRef.current = drawStatic;

    const tick = (ts: number) => {
      if (disposed || mq.matches) {
        frame = 0;
        return;
      }
      const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
      lastTs = ts;
      const damp = 1 - Math.exp(-5.5 * dt);
      const target = targetRef.current;
      (Object.keys(cur) as (keyof Rig)[]).forEach((k) => {
        cur[k] += (target[k] - cur[k]) * damp;
      });
      phase += dt;
      const amp = stateRef.current === "listening" ? (amplitudeRef?.current ?? 0) : 0;
      draw(cur, phase, amp);
      frame = requestAnimationFrame(tick);
    };

    const reset = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      lastTs = 0;
      if (mq.matches) drawStatic();
      else frame = requestAnimationFrame(tick);
    };

    reset();
    mq.addEventListener("change", reset);
    return () => {
      disposed = true;
      drawStaticRef.current = null;
      cancelAnimationFrame(frame);
      mq.removeEventListener("change", reset);
    };
  }, [amplitudeRef]);

  return (
    <canvas
      className="presence"
      aria-hidden="true"
      ref={canvas}
      width={540}
      height={300}
      data-state={state}
    />
  );
}
