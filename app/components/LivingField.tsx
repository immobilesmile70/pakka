"use client";

import { useEffect, useRef, useState } from "react";

export type FieldState =
  | "idle"
  | "listening"
  | "ready"
  | "waiting"
  | "awaiting"
  | "incoming"
  | "reconnecting"
  | "comparing"
  | "conflict"
  | "clarifying"
  | "agreed";

type Params = {
  aX: number;
  aY: number;
  bX: number;
  bY: number;
  aRad: number;
  bRad: number;
  aStr: number;
  bStr: number;
  turb: number;
  speed: number;
  tension: number;
  agree: number;
  focus: number;
  particles: number;
  activeA: number;
  activeB: number;
  breathAmt: number;
};

function targetFor(state: FieldState, activeSide: "a" | "b"): Params {
  switch (state) {
    case "listening":
      return activeSide === "a"
        ? {
            aX: -0.22,
            aY: -0.02,
            bX: 0.72,
            bY: 0.2,
            aRad: 0.78,
            bRad: 0.46,
            aStr: 0.36,
            bStr: 0.1,
            turb: 0.56,
            speed: 0.58,
            tension: 0,
            agree: 0,
            focus: 0,
            particles: 0.48,
            activeA: 1,
            activeB: 0,
            breathAmt: 0,
          }
        : {
            aX: -0.72,
            aY: 0.2,
            bX: 0.22,
            bY: -0.02,
            aRad: 0.46,
            bRad: 0.78,
            aStr: 0.1,
            bStr: 0.36,
            turb: 0.56,
            speed: 0.58,
            tension: 0,
            agree: 0,
            focus: 0,
            particles: 0.48,
            activeA: 0,
            activeB: 1,
            breathAmt: 0,
          };
    case "ready":
      return activeSide === "a"
        ? {
            aX: -0.46,
            aY: 0.08,
            bX: 0.74,
            bY: -0.18,
            aRad: 0.68,
            bRad: 0.44,
            aStr: 0.28,
            bStr: 0.11,
            turb: 0.2,
            speed: 0.2,
            tension: 0,
            agree: 0,
            focus: 0,
            particles: 0.12,
            activeA: 0.35,
            activeB: 0,
            breathAmt: 0,
          }
        : {
            aX: -0.74,
            aY: -0.18,
            bX: 0.46,
            bY: 0.08,
            aRad: 0.44,
            bRad: 0.68,
            aStr: 0.11,
            bStr: 0.28,
            turb: 0.2,
            speed: 0.2,
            tension: 0,
            agree: 0,
            focus: 0,
            particles: 0.12,
            activeA: 0,
            activeB: 0.35,
            breathAmt: 0,
          };
    case "waiting":
      return {
        aX: -0.54,
        aY: 0.06,
        bX: 0.56,
        bY: -0.08,
        aRad: 0.66,
        bRad: 0.64,
        aStr: 0.28,
        bStr: 0.24,
        turb: 0.3,
        speed: 0.28,
        tension: 0,
        agree: 0,
        focus: 0,
        particles: 0.22,
        activeA: 0.2,
        activeB: 0.35,
        breathAmt: 0.45,
      };
    case "awaiting":
      // Calm, organic breathing state for waiting on another person — not AI processing.
      return {
        aX: activeSide === "a" ? -0.34 : -0.44,
        aY: 0.04,
        bX: activeSide === "b" ? 0.34 : 0.44,
        bY: -0.04,
        aRad: 0.78,
        bRad: 0.78,
        aStr: activeSide === "a" ? 0.28 : 0.2,
        bStr: activeSide === "b" ? 0.28 : 0.2,
        turb: 0.16,
        speed: 0.11,
        tension: 0,
        agree: 0,
        focus: 0.44,
        particles: 0.08,
        activeA: activeSide === "a" ? 0.4 : 0.2,
        activeB: activeSide === "b" ? 0.4 : 0.2,
        breathAmt: 1.0,
      };
    case "incoming":
      // Poised, clear decision surface with gentle central cotton-paper light.
      return {
        aX: -0.4,
        aY: 0.06,
        bX: 0.4,
        bY: 0.06,
        aRad: 0.68,
        bRad: 0.68,
        aStr: 0.23,
        bStr: 0.23,
        turb: 0.18,
        speed: 0.14,
        tension: 0,
        agree: 0.1,
        focus: 0.72,
        particles: 0.09,
        activeA: 0.25,
        activeB: 0.25,
        breathAmt: 0.35,
      };
    case "reconnecting":
      return {
        aX: -0.52,
        aY: 0.02,
        bX: 0.52,
        bY: -0.02,
        aRad: 0.62,
        bRad: 0.62,
        aStr: 0.17,
        bStr: 0.17,
        turb: 0.14,
        speed: 0.12,
        tension: 0.12,
        agree: 0,
        focus: 0.5,
        particles: 0.04,
        activeA: 0,
        activeB: 0,
        breathAmt: 0.65,
      };
    case "comparing":
      return {
        aX: -0.11,
        aY: 0.04,
        bX: 0.11,
        bY: -0.04,
        aRad: 0.84,
        bRad: 0.84,
        aStr: 0.42,
        bStr: 0.4,
        turb: 0.96,
        speed: 0.86,
        tension: 0.04,
        agree: 0,
        focus: 0.22,
        particles: 0.96,
        activeA: 0.5,
        activeB: 0.5,
        breathAmt: 0,
      };
    case "conflict":
      return {
        aX: -0.34,
        aY: 0.05,
        bX: 0.34,
        bY: -0.05,
        aRad: 0.66,
        bRad: 0.66,
        aStr: 0.26,
        bStr: 0.26,
        turb: 0.36,
        speed: 0.28,
        tension: 0.66,
        agree: 0,
        focus: 0.12,
        particles: 0.26,
        activeA: 0,
        activeB: 0,
        breathAmt: 0,
      };
    case "clarifying":
      return {
        aX: -0.46,
        aY: 0.14,
        bX: 0.46,
        bY: 0.14,
        aRad: 0.64,
        bRad: 0.64,
        aStr: 0.24,
        bStr: 0.24,
        turb: 0.28,
        speed: 0.24,
        tension: 0.24,
        agree: 0,
        focus: 0.68,
        particles: 0.2,
        activeA: 0,
        activeB: 0,
        breathAmt: 0,
      };
    case "agreed":
      return {
        aX: -0.03,
        aY: 0.04,
        bX: 0.03,
        bY: -0.04,
        aRad: 0.96,
        bRad: 0.96,
        aStr: 0.34,
        bStr: 0.3,
        turb: 0.28,
        speed: 0.26,
        tension: 0,
        agree: 0.94,
        focus: 0.16,
        particles: 0.42,
        activeA: 0,
        activeB: 0,
        breathAmt: 0.25,
      };
    default:
      return {
        aX: -0.52,
        aY: 0.14,
        bX: 0.52,
        bY: -0.12,
        aRad: 0.74,
        bRad: 0.7,
        aStr: 0.31,
        bStr: 0.3,
        turb: 0.25,
        speed: 0.19,
        tension: 0,
        agree: 0,
        focus: 0,
        particles: 0.18,
        activeA: 0,
        activeB: 0,
        breathAmt: 0,
      };
  }
}

const FIELD_VERT = `
attribute vec2 aPos;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
}
`;

const FIELD_FRAG = `
precision highp float;

uniform vec2 uRes;
uniform float uTime;
uniform vec2 uAPos;
uniform vec2 uBPos;
uniform float uARad;
uniform float uBRad;
uniform float uAStr;
uniform float uBStr;
uniform float uTurb;
uniform float uTension;
uniform float uAgree;
uniform float uFocus;
uniform float uAmp;
uniform float uActiveA;
uniform float uActiveB;
uniform float uBreath;

vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

float snoise(vec2 v) {
  const vec4 C = vec4(
    0.211324865405187,
    0.366025403784439,
    -0.577350269189626,
    0.024390243902439
  );
  vec2 i = floor(v + dot(v, C.yy));
  vec2 x0 = v - i + dot(i, C.xx);
  vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
  vec4 x12 = x0.xyxy + C.xxzz;
  x12.xy -= i1;
  i = mod289(i);
  vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
  vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
  m = m * m;
  m = m * m;
  vec3 x = 2.0 * fract(p * C.www) - 1.0;
  vec3 h = abs(x) - 0.5;
  vec3 ox = floor(x + 0.5);
  vec3 a0 = x - ox;
  m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
  vec3 g;
  g.x = a0.x * x0.x + h.x * x0.y;
  g.yz = a0.yz * x12.xz + h.yz * x12.yw;
  return 130.0 * dot(m, g);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 3; i++) {
    v += a * snoise(p);
    p = rot * p * 1.92;
    a *= 0.5;
  }
  return v;
}

float grain(vec2 co) {
  return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / max(uRes.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 1.65;

  // Domain-warped organic ink-wash motion
  vec2 q = vec2(
    fbm(p * 0.72 + vec2(uTime * 0.14, -uTime * 0.1)),
    fbm(p * 0.72 + vec2(4.2 - uTime * 0.11, 1.7 + uTime * 0.13))
  );
  vec2 r = vec2(
    fbm(p * 0.95 + q * (0.75 + uTurb * 0.85) + vec2(1.7, 9.2) + uTime * 0.09),
    fbm(p * 0.95 + q * (0.75 + uTurb * 0.85) + vec2(8.3, 2.8) - uTime * 0.08)
  );
  vec2 warped = p + r * (0.18 + uTurb * 0.34 + uAmp * 0.14);

  vec2 aCenter = uAPos * vec2(min(aspect, 1.65), 1.0) * 0.92;
  vec2 bCenter = uBPos * vec2(min(aspect, 1.65), 1.0) * 0.92;

  float aBoost = 1.0 + uAmp * 0.24 * uActiveA + uBreath * 0.095;
  float bBoost = 1.0 + uAmp * 0.24 * uActiveB + uBreath * 0.085;

  float dA = length((warped - aCenter) / max(uARad * aBoost, 0.2));
  float dB = length((warped - bCenter) / max(uBRad * bBoost, 0.2));

  // Soft watercolor silhouettes
  float fieldA = smoothstep(1.38, 0.08, dA);
  float fieldB = smoothstep(1.38, 0.08, dB);
  fieldA = fieldA * fieldA * (3.0 - 2.0 * fieldA);
  fieldB = fieldB * fieldB * (3.0 - 2.0 * fieldB);

  // Palette (exact brand tokens)
  vec3 ivory = vec3(0.9686, 0.9529, 0.9176);      // #F7F3EA
  vec3 blue = vec3(0.4431, 0.6157, 0.7451);       // #719DBE
  vec3 amber = vec3(0.9373, 0.7216, 0.4078);      // #EFB868
  vec3 agreed = vec3(0.3216, 0.4863, 0.3882);     // #527C63
  vec3 vermilion = vec3(0.7216, 0.2863, 0.2431);  // #B8493E
  vec3 warmLight = vec3(0.992, 0.976, 0.945);

  // Gentle paper luminance bloom in center for effortless reading contrast
  float centerMask = exp(-dot(p * vec2(0.75, 1.05), p * vec2(0.75, 1.05)) * 1.15);

  vec3 col = ivory;

  // Harmonize pigments gently toward sage green as agreement converges
  vec3 toneA = mix(blue, mix(blue, agreed, 0.78), uAgree);
  vec3 toneB = mix(amber, mix(agreed, vec3(0.56, 0.71, 0.58), 0.42), uAgree);

  float alphaA = fieldA * (uAStr + uAmp * 0.14 * uActiveA);
  float alphaB = fieldB * (uBStr + uAmp * 0.14 * uActiveB);

  // Layer washes with subtle luminous overlap during comparison
  col = mix(col, toneA, clamp(alphaA, 0.0, 0.58));
  col = mix(col, toneB, clamp(alphaB, 0.0, 0.56));

  // Delicate silk ribbon where both fields meet during comparison
  float overlap = fieldA * fieldB;
  float ribbon = smoothstep(0.08, 0.52, overlap) * (0.5 + 0.5 * sin(r.x * 4.5 + uTime * 1.2));
  vec3 meetTint = mix(mix(blue, amber, 0.5), agreed, uAgree);
  col = mix(col, meetTint, ribbon * (0.18 + uTurb * 0.16) * (1.0 - uTension * 0.65));

  // Restrained vermilion separation seam on conflict
  if (uTension > 0.01) {
    float sx = abs(warped.x) * 3.8 + r.y * 0.55;
    float seam = exp(-(sx * sx));
    float seamV = smoothstep(1.15, 0.15, abs(warped.y));
    float sMask = seam * seamV * uTension;
    col = mix(col, vermilion, clamp(sMask * 0.22, 0.0, 0.22));
    col = mix(col, amber, clamp(sMask * 0.08, 0.0, 0.08));
  }

  // Calm focal band during clarification / waiting (subtle bright cotton paper highlight)
  if (uFocus > 0.01) {
    float py = p.y * 1.7;
    float band = exp(-(py * py)) * centerMask;
    col = mix(col, warmLight, band * (uFocus * 0.28 + uBreath * 0.08));
  }

  // Agreement halo bloom from center
  if (uAgree > 0.01) {
    float halo = exp(-dot(p * 0.78, p * 0.78)) * uAgree;
    col = mix(col, agreed, halo * 0.11);
  }

  // Preserve crisp central readability slightly on idle/ready
  col = mix(col, ivory, centerMask * (0.24 * (1.0 - uTurb * 0.62) * (1.0 - uAgree * 0.35)));

  // Subtle cotton paper tooth grain
  col += grain(gl_FragCoord.xy + vec2(fract(uTime * 0.03) * 17.0, 0.0)) * 0.022;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const PARTICLE_VERT = `
attribute vec3 aSeed; // x: base angle, y: radius/offset, z: side (0=A, 1=B, 0.5=mid)
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uAPos;
uniform vec2 uBPos;
uniform float uTurb;
uniform float uAgree;
uniform float uTension;
uniform float uParticles;
uniform float uAmp;
uniform float uPixelRatio;

varying float vAlpha;
varying vec3 vColor;

void main() {
  float aspect = uRes.x / max(uRes.y, 1.0);
  float phase = aSeed.x + uTime * (0.14 + 0.32 * uTurb) * (aSeed.z > 0.5 ? -1.0 : 1.0);
  float orbit = (0.18 + aSeed.y * 0.54) * (1.0 + 0.25 * sin(uTime * 0.4 + aSeed.x * 3.0));

  vec2 anchor = mix(uAPos, uBPos, aSeed.z);
  // During compare or agreed, particles weave smoothly across the shared center
  float pull = clamp(uTurb * 0.72 + uAgree * 0.85, 0.0, 1.0);
  anchor = mix(anchor, vec2(0.0, 0.0), pull * 0.6);

  vec2 pos = anchor + vec2(
    cos(phase) * orbit * (1.1 + uTurb * 0.35),
    sin(phase * 1.27 + aSeed.y * 4.0) * orbit * 0.68
  );

  // Subtle vertical drift
  pos.y += sin(uTime * 0.35 + aSeed.x * 5.0) * (0.04 + uAmp * 0.06);

  vec2 clip = vec2(pos.x / max(aspect * 0.68, 0.75), pos.y * 1.05);
  gl_Position = vec4(clip, 0.0, 1.0);
  gl_PointSize = (3.5 + aSeed.y * 5.2 + uAmp * 3.5) * uPixelRatio;

  vec3 blue = vec3(0.36, 0.54, 0.69);
  vec3 amber = vec3(0.88, 0.62, 0.27);
  vec3 agreed = vec3(0.32, 0.49, 0.39);
  vec3 vermilion = vec3(0.72, 0.29, 0.24);

  vec3 base = mix(blue, amber, aSeed.z);
  base = mix(base, agreed, uAgree * 0.85);
  base = mix(base, vermilion, uTension * step(0.42, aSeed.z) * step(aSeed.z, 0.58) * 0.7);
  vColor = base;

  float edge = 1.0 - smoothstep(0.6, 1.15, length(clip));
  float twinkle = 0.65 + 0.35 * sin(uTime * 1.6 + aSeed.x * 11.0);
  vAlpha = uParticles * edge * twinkle * (0.28 + aSeed.y * 0.38);
}
`;

const PARTICLE_FRAG = `
precision mediump float;
varying float vAlpha;
varying vec3 vColor;

void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = dot(c, c);
  if (d > 0.25) discard;
  float soft = smoothstep(0.25, 0.01, d);
  gl_FragColor = vec4(vColor, vAlpha * soft * soft);
}
`;

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGLRenderingContext, vsSrc: string, fsSrc: string) {
  const vs = compile(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) {
    if (vs) gl.deleteShader(vs);
    if (fs) gl.deleteShader(fs);
    return null;
  }
  const prog = gl.createProgram();
  if (!prog) {
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    return null;
  }
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

export function LivingField({
  state,
  activeSide = "a",
  amplitudeRef,
}: {
  state: FieldState;
  activeSide?: "a" | "b";
  amplitudeRef?: React.RefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const targetRef = useRef<Params>(targetFor(state, activeSide));
  const [fallback, setFallback] = useState(false);
  const drawStaticRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    targetRef.current = targetFor(state, activeSide);
    drawStaticRef.current?.();
  }, [state, activeSide]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    if (!gl) {
      setFallback(true);
      return;
    }

    const fieldProg = createProgram(gl, FIELD_VERT, FIELD_FRAG);
    const pointProg = createProgram(gl, PARTICLE_VERT, PARTICLE_FRAG);
    if (!fieldProg || !pointProg) {
      if (fieldProg) gl.deleteProgram(fieldProg);
      if (pointProg) gl.deleteProgram(pointProg);
      setFallback(true);
      return;
    }

    // Fullscreen quad
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    // Deterministic sparse flow particles (92 points)
    const count = 92;
    const seeds = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
      const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
      seeds[i * 3] = (s1 - Math.floor(s1)) * Math.PI * 2;
      seeds[i * 3 + 1] = 0.14 + (s2 - Math.floor(s2)) * 0.86;
      seeds[i * 3 + 2] = i % 3 === 0 ? 0.5 : i % 2 === 0 ? 0.08 : 0.92;
    }
    const pointBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
    gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);

    const fLoc = {
      aPos: gl.getAttribLocation(fieldProg, "aPos"),
      uRes: gl.getUniformLocation(fieldProg, "uRes"),
      uTime: gl.getUniformLocation(fieldProg, "uTime"),
      uAPos: gl.getUniformLocation(fieldProg, "uAPos"),
      uBPos: gl.getUniformLocation(fieldProg, "uBPos"),
      uARad: gl.getUniformLocation(fieldProg, "uARad"),
      uBRad: gl.getUniformLocation(fieldProg, "uBRad"),
      uAStr: gl.getUniformLocation(fieldProg, "uAStr"),
      uBStr: gl.getUniformLocation(fieldProg, "uBStr"),
      uTurb: gl.getUniformLocation(fieldProg, "uTurb"),
      uTension: gl.getUniformLocation(fieldProg, "uTension"),
      uAgree: gl.getUniformLocation(fieldProg, "uAgree"),
      uFocus: gl.getUniformLocation(fieldProg, "uFocus"),
      uAmp: gl.getUniformLocation(fieldProg, "uAmp"),
      uActiveA: gl.getUniformLocation(fieldProg, "uActiveA"),
      uActiveB: gl.getUniformLocation(fieldProg, "uActiveB"),
      uBreath: gl.getUniformLocation(fieldProg, "uBreath"),
    };

    const pLoc = {
      aSeed: gl.getAttribLocation(pointProg, "aSeed"),
      uRes: gl.getUniformLocation(pointProg, "uRes"),
      uTime: gl.getUniformLocation(pointProg, "uTime"),
      uAPos: gl.getUniformLocation(pointProg, "uAPos"),
      uBPos: gl.getUniformLocation(pointProg, "uBPos"),
      uTurb: gl.getUniformLocation(pointProg, "uTurb"),
      uAgree: gl.getUniformLocation(pointProg, "uAgree"),
      uTension: gl.getUniformLocation(pointProg, "uTension"),
      uParticles: gl.getUniformLocation(pointProg, "uParticles"),
      uAmp: gl.getUniformLocation(pointProg, "uAmp"),
      uPixelRatio: gl.getUniformLocation(pointProg, "uPixelRatio"),
    };

    const current: Params = { ...targetRef.current };
    let smoothAmp = 0;
    let simTime = 1.4;
    let breathTime = 0;
    let lastTs = 0;
    let raf = 0;
    let pixelRatio = 1;
    let visible = true;
    let inView = true;
    let disposed = false;

    const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reduced = motionQuery.matches;

    function resize() {
      if (!canvas || !gl) return;
      // Keep the ambient field below two megapixels on large, high-DPI displays.
      const budget = Math.sqrt(2_000_000 / Math.max(1, innerWidth * innerHeight));
      pixelRatio = Math.min(window.devicePixelRatio || 1, 1.5, budget);
      const w = Math.max(1, Math.floor(window.innerWidth * pixelRatio));
      const h = Math.max(1, Math.floor(window.innerHeight * pixelRatio));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, canvas.width, canvas.height);
    }

    function render(p: Params, t: number, amp: number, breath: number) {
      if (!gl || !canvas) return;
      gl.disable(gl.BLEND);
      gl.useProgram(fieldProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
      gl.enableVertexAttribArray(fLoc.aPos);
      gl.vertexAttribPointer(fLoc.aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(fLoc.uRes, canvas.width, canvas.height);
      gl.uniform1f(fLoc.uTime, t);
      gl.uniform2f(fLoc.uAPos, p.aX, p.aY);
      gl.uniform2f(fLoc.uBPos, p.bX, p.bY);
      gl.uniform1f(fLoc.uARad, p.aRad);
      gl.uniform1f(fLoc.uBRad, p.bRad);
      gl.uniform1f(fLoc.uAStr, p.aStr);
      gl.uniform1f(fLoc.uBStr, p.bStr);
      gl.uniform1f(fLoc.uTurb, p.turb);
      gl.uniform1f(fLoc.uTension, p.tension);
      gl.uniform1f(fLoc.uAgree, p.agree);
      gl.uniform1f(fLoc.uFocus, p.focus);
      gl.uniform1f(fLoc.uAmp, amp);
      gl.uniform1f(fLoc.uActiveA, p.activeA);
      gl.uniform1f(fLoc.uActiveB, p.activeB);
      gl.uniform1f(fLoc.uBreath, breath);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (p.particles > 0.02) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(pointProg);
        gl.bindBuffer(gl.ARRAY_BUFFER, pointBuf);
        gl.enableVertexAttribArray(pLoc.aSeed);
        gl.vertexAttribPointer(pLoc.aSeed, 3, gl.FLOAT, false, 0, 0);

        gl.uniform2f(pLoc.uRes, canvas.width, canvas.height);
        gl.uniform1f(pLoc.uTime, t);
        gl.uniform2f(pLoc.uAPos, p.aX, p.aY);
        gl.uniform2f(pLoc.uBPos, p.bX, p.bY);
        gl.uniform1f(pLoc.uTurb, p.turb);
        gl.uniform1f(pLoc.uAgree, p.agree);
        gl.uniform1f(pLoc.uTension, p.tension);
        gl.uniform1f(pLoc.uParticles, p.particles);
        gl.uniform1f(pLoc.uAmp, amp);
        gl.uniform1f(pLoc.uPixelRatio, pixelRatio);
        gl.drawArrays(gl.POINTS, 0, count);
      }
    }

    function drawStatic() {
      if (disposed || !reduced) return;
      Object.assign(current, targetRef.current);
      resize();
      render(current, simTime, 0, 0);
    }
    drawStaticRef.current = drawStatic;

    function tick(ts: number) {
      if (disposed || reduced || !visible || !inView) {
        raf = 0;
        return;
      }
      // No need to shade static paper at the full refresh rate of a 120Hz panel.
      if (lastTs && ts - lastTs < 30 && !amplitudeRef?.current) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
      lastTs = ts;

      const target = targetRef.current;
      const damp = 1 - Math.exp(-2.8 * dt);
      (Object.keys(current) as (keyof Params)[]).forEach((k) => {
        current[k] += (target[k] - current[k]) * damp;
      });

      const rawAmp = amplitudeRef?.current ?? 0;
      const ampDamp = rawAmp > smoothAmp ? 1 - Math.exp(-16 * dt) : 1 - Math.exp(-6 * dt);
      smoothAmp += (rawAmp - smoothAmp) * ampDamp;

      simTime += dt * (0.24 + current.speed * 1.15);
      // Slow ~6.8s organic breathing wave for waiting/incoming states.
      breathTime += dt * 0.92;
      const breath = (0.5 + 0.5 * Math.sin(breathTime)) * current.breathAmt;
      render(current, simTime, smoothAmp, breath);
      raf = requestAnimationFrame(tick);
    }

    function startLoop() {
      if (disposed || reduced || !visible || !inView || raf) return;
      lastTs = 0;
      raf = requestAnimationFrame(tick);
    }

    const onResize = () => {
      resize();
      if (reduced) render(targetRef.current, simTime, 0, 0);
    };
    const onVisibility = () => {
      visible = document.visibilityState === "visible";
      if (visible) {
        if (reduced) drawStatic();
        else startLoop();
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    };
    const onMotion = (e: MediaQueryListEvent) => {
      reduced = e.matches;
      if (reduced) {
        if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
        drawStatic();
      } else {
        startLoop();
      }
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      disposed = true;
      drawStaticRef.current = null;
      if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
      setFallback(true);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        inView = entries.some((entry) => entry.isIntersecting);
        if (inView) {
          if (reduced) drawStatic();
          else startLoop();
        } else if (raf) {
          cancelAnimationFrame(raf);
          raf = 0;
        }
      },
      { threshold: 0.01 },
    );
    observer.observe(canvas);

    resize();
    if (reduced) render(current, simTime, 0, 0);
    else startLoop();

    window.addEventListener("resize", onResize);
    document.addEventListener("visibilitychange", onVisibility);
    motionQuery.addEventListener("change", onMotion);
    canvas.addEventListener("webglcontextlost", onLost);

    return () => {
      disposed = true;
      drawStaticRef.current = null;
      if (raf) cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      motionQuery.removeEventListener("change", onMotion);
      canvas.removeEventListener("webglcontextlost", onLost);
      gl.deleteBuffer(quadBuf);
      gl.deleteBuffer(pointBuf);
      gl.deleteProgram(fieldProg);
      gl.deleteProgram(pointProg);
    };
  }, [amplitudeRef]);

  return (
    <div
      className={fallback ? "living-field living-field--fallback" : "living-field"}
      data-field-state={state}
      data-side={activeSide}
      aria-hidden="true"
    >
      {!fallback && <canvas ref={canvasRef} />}
    </div>
  );
}
