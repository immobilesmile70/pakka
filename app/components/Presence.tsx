"use client";
import { useEffect, useRef } from "react";

export type Moment =
  "waiting" | "listening" | "thinking" | "speaking" | "applying" | "error";

export function Presence({
  state = "waiting",
  amplitudeRef,
}: {
  state?: Moment;
  amplitudeRef?: React.RefObject<number>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    function draw(time: number) {
      if (!ctx) return;
      const moving = !mq.matches && state !== "waiting" && state !== "error";
      const level = state === "listening" ? (amplitudeRef?.current ?? 0) : 0;
      const t = moving ? time * 0.001 : 0;
      const scale = moving
        ? 1 +
          level * 0.18 +
          Math.sin(t * (state === "speaking" ? 5 : 2)) * 0.045
        : 1;
      ctx.setTransform(3, 0, 0, 3, 270, 150);
      ctx.clearRect(-90, -50, 180, 100);
      ctx.scale(scale, scale);
      for (const side of [-1, 1]) {
        const x = side * (state === "applying" ? 10 : 19);
        const ink = side < 0 ? "44,91,126" : "183,116,26";
        const wash = side < 0 ? "113,157,190" : "239,184,104";
        ctx.save();
        ctx.translate(x, 0);
        ctx.rotate(side * (0.24 + 0.17 * Math.sin(t * 1.6)));
        const g = ctx.createRadialGradient(-x * 0.6, 0, 1, 0, 0, 43);
        g.addColorStop(0, "rgba(" + wash + ",.64)");
        g.addColorStop(1, "rgba(" + wash + ",0)");
        ctx.fillStyle = g;
        ctx.fillRect(-44, -44, 88, 88);
        for (let i = 0; i < 11; i++) {
          ctx.rotate(side * (0.051 + 0.022 * Math.cos(t * 2 + i * 0.16)));
          ctx.beginPath();
          ctx.ellipse(0, 0, 35 - i * 0.24, 22 + i * 0.64, 0, 0, Math.PI * 2);
          ctx.strokeStyle = "rgba(" + ink + "," + (i === 0 ? 0.8 : 0.23) + ")";
          ctx.lineWidth = i === 0 ? 1 : 0.65;
          ctx.stroke();
        }
        ctx.restore();
      }
      if (moving) frame = requestAnimationFrame(draw);
    }
    const reset = () => {
      cancelAnimationFrame(frame);
      draw(0);
    };
    reset();
    mq.addEventListener("change", reset);
    return () => {
      cancelAnimationFrame(frame);
      mq.removeEventListener("change", reset);
    };
  }, [state, amplitudeRef]);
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
