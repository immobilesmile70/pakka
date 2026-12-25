# PAKKA? Design System

A calm, contemporary Indian editorial design language for two people verifying an agreement aloud. Inspired by conversation, handwritten notes, cotton paper, and mutual trust—never a SaaS dashboard.

## 1. Core Principles

1. **Five-second clarity** — Every screen serves one purpose and presents one visually dominant action.
2. **Voice-first, paper-grounded** — Recording feels tactile and immediate like a premium pocket voice recorder; reviewed agreements feel like freshly pressed cotton paper ready to sign.
3. **Two perspectives, one shared record** — Participant A and Participant B each carry a distinct, calm color identity that visibly drifts, meets, separates on tension, and converges into green only when both confirm.
4. **Full-viewport progression** — Normal desktop (`1280×720`–`1440×900`) and mobile (`390×844`) workflows occupy `100dvh` without page scrolling. Longer content uses stage transitions, pagination, internal smooth scroll regions, and contextual `<dialog>` sheets so essential actions always remain reachable (including under zoom, short viewports, and virtual keyboards).
5. **Progressive disclosure of AI** — All ten Sarvam capabilities appear at the exact moment they are useful. Model names, confidence probabilities, source transcripts, and independent audit evidence sit behind contextual Details and About sheets.
6. **Honest states only** — Never fabricate progress percentages, backend stages, remote share links, or confirmation states.

## 2. Color Tokens

Strictly light, warm paper polarity (`color-scheme: light`).

| Token | Hex | Role |
| --- | --- | --- |
| `--ivory` | `#F7F3EA` | Primary canvas / warm cotton paper background |
| `--paper` | `#FDFBF6` | Elevated reading surface (agreement sheet, dialog, active card) |
| `--ink` | `#172A40` | Primary text, headlines, dominant pill controls |
| `--ink-soft` | `rgba(23, 42, 64, 0.68)` | Secondary prose, helper captions, metadata (≥ 4.5:1 on ivory) |
| `--ink-faint` | `rgba(23, 42, 64, 0.42)` | Placeholders, disabled markers, subtle ticks |
| `--rule` | `rgba(23, 42, 64, 0.13)` | Hairline borders and horizontal dividers |
| `--rule-strong` | `rgba(23, 42, 64, 0.28)` | Hover borders and active underlines |
| `--side-a` | `#719DBE` | Participant A — muted voice blue (field, accent rule, identity mark) |
| `--side-a-ink` | `#2E5D80` | Participant A accessible text on ivory/paper (≥ 5.4:1 contrast) |
| `--side-a-wash` | `rgba(113, 157, 190, 0.14)` | Subtle tint for Participant A callouts |
| `--side-b` | `#EFB868` | Participant B — warm voice amber (field, accent rule, identity mark) |
| `--side-b-ink` | `#7C5312` | Participant B accessible text on ivory/paper (≥ 5.6:1 contrast) |
| `--side-b-wash` | `rgba(239, 184, 104, 0.18)` | Subtle tint for Participant B callouts |
| `--agreed` | `#527C63` | Confirmed agreement green (text, checkmark, convergence shader) |
| `--agreed-wash` | `rgba(82, 124, 99, 0.13)` | Subtle confirmed tint |
| `--conflict` | `#B8493E` | Contradiction vermilion (status label, accent bar, tension separation) |
| `--conflict-wash` | `rgba(184, 73, 62, 0.10)` | Subtle tint on conflicting term callouts |

**Accessibility invariant:** Never rely on color alone. Pair every status color with an explicit text label (`Aligned`, `Conflict`, `Unclear`) and distinct geometric marker or rule.

## 3. Typography

- **Display / Wordmark / Headlines:** `Bricolage Grotesque Variable` — expressive editorial grotesque with warmth and crisp authority. Tight optical tracking (`-0.035em` on hero headlines, `-0.02em` on stage titles), balanced line breaks (`text-wrap: balance`).
- **UI / Body / Transcripts:** `Manrope Variable` — calm, generous counters, crisp numerals (`font-variant-numeric: tabular-nums` on timers, counters, and currency amounts).
- **Indian Script Fallbacks:** Self-hosted `@fontsource` Noto Sans families mapped via `lang` attribute and font stack so only the rendered script subsets load:
  - `hi`, `mr`: `Noto Sans Devanagari`
  - `gu`: `Noto Sans Gujarati`
  - `bn`: `Noto Sans Bengali`
  - `pa`: `Noto Sans Gurmukhi`
  - `ta`: `Noto Sans Tamil`
  - `te`: `Noto Sans Telugu`
  - `kn`: `Noto Sans Kannada`
  - `ml`: `Noto Sans Malayalam`
  - `or`: `Noto Sans Oriya`

### Type Scale

| Role | Size | Weight | Line Height | Tracking |
| --- | --- | --- | --- | --- |
| Home hero (`What did you agree to?`) | `clamp(2.5rem, 6.2vw, 5.15rem)` | 520 | 1.02 | `-0.04em` |
| Confirmation hero (`Pakka!`) | `clamp(3rem, 7vw, 5.5rem)` | 560 | 1.0 | `-0.04em` |
| Stage headline | `clamp(1.75rem, 3.6vw, 2.85rem)` | 500 | 1.12 | `-0.03em` |
| Clarification question / term | `clamp(1.3rem, 2.4vw, 1.85rem)` | 500 | 1.25 | `-0.02em` |
| Body / transcript | `1rem`–`1.125rem` | 400–500 | 1.55 | `0` |
| Button / control | `0.9375rem` | 600 | 1.2 | `-0.01em` |
| Caption / meta / Indic label | `0.8125rem`–`0.875rem` | 500 | 1.45 | `0` |

Indic text automatically increases `line-height` to `1.68` so ascenders, matras, and conjuncts never clip.

## 4. Layout & Rhythm

- **Shell:** 3-row viewport grid (`auto / minmax(0, 1fr) auto`) spanning `100dvh`, max content width `1040px` (reading width `680px` on focused screens, `960px` on side-by-side comparison).
- **Spacing scale:** `4 · 8 · 12 · 16 · 24 · 32 · 48 · 64px`.
- **Borders:** Single `1px` hairlines using `--rule`. Avoid nested cards inside cards.
- **Radius:** Generous editorial curves — `999px` for primary/secondary pills and microphone trigger, `20px`–`24px` for paper sheets and dialogs, `12px` for inputs.
- **Elevation:** Flat and paper-honest; subtle diffused tint shadows reserved only for the floating tactile microphone button and modal dialogs.
- **Paper texture:** Lightweight procedural grain directly inside the WebGL fragment shader (and subtle CSS radial fallback when WebGL is unavailable).

## 5. Living WebGL Shader (`LivingField`)

A single fixed GPU-rendered `<canvas>` behind all DOM content (`position: fixed; inset: 0; pointer-events: none; z-index: 0`) combines:
1. A domain-warped organic dual colour-field fragment shader representing **Participant A** (`#719DBE`) and **Participant B** (`#EFB868`) drifting on `#F7F3EA` ivory paper with fine monochromatic tooth grain.
2. A sparse GPU `gl.POINTS` particle layer (`96` points) drifting along the gradient flow, awakening during comparison and settling into calm harmony on agreement.

### State Uniform Choreography

All parameters exponentially damp per frame (`dt`-clamped) so transitions never snap:

| App State | Behaviour |
| --- | --- |
| `idle` | Barely perceptible breathing drift; calm left blue & right amber horizons with wide ivory center |
| `listening` | Active participant field pulses organically with real Web Audio `AnalyserNode` amplitude (`amplitudeRef`, zero React re-renders) |
| `ready` | Active field settles into a poised, crisp pool |
| `waiting` | Side A blue remains steady on the left while Side B amber slowly blooms on the right |
| `comparing` | Signature turbulence — blue and amber sweep inward, interleave organically, particles illuminate along the flow |
| `conflict` | Restrained vermilion `#B8493E` / amber seam separates the two fields subtly |
| `clarifying` | Soft warm luminous focus band draws calm attention toward the center area |
| `agreed` | Signature convergence — both fields merge seamlessly into a harmonious green-tinted `#527C63` wash |

### Performance & Accessibility Guardrails
- `devicePixelRatio` capped at `1.5`.
- Paused via `document.visibilitychange` and `IntersectionObserver`.
- `prefers-reduced-motion: reduce`: renders a single static frame per state change (zero continuous `requestAnimationFrame` loop).
- Graceful WebGL-unavailable / context-lost fallback using static layered ivory/blue/amber/green radial gradients.
- Full GPU resource teardown on unmount.

## 6. Motion System

Uses `motion/react` wrapped in `<MotionConfig reducedMotion="user">`:

- **Physical controls (mic press, selection pills, confirmation ticks):** crisp spring `{ type: "spring", stiffness: 460, damping: 32, mass: 0.7 }`.
- **Stage entrances / exits:** short, interruptible ease-out (`[0.22, 1, 0.36, 1]`, `220ms`–`340ms`), subtle vertical shift (`10px`–`14px`).
- **Comparison reveal:** choreographed simultaneous reveal of both interpretations (A slides slightly from left, B slides slightly from right in sync, `380ms` ease-out).
- **Avoid:** decorative looping bounces, blocking delays, neon glows, layout-thrashing animations. Only `transform`, `opacity`, and `clip-path` animate.

## 7. Anti-Patterns to Reject

- SaaS sidebars, KPI cards, bento grids, metric ribbons, or stacked multi-box forms.
- Listing ten API/model names as visible product modules on the main screen.
- Heavy glassmorphism (`backdrop-filter` soup), drop-shadow stacks, neon purple/blue AI gradients.
- Unrequested dark-mode overrides breaking the warm cotton-paper aesthetic.
- Exposing Participant A's private submission to Participant B prior to comparison reveal.
- Fake progress percentages, fake remote share links, or unconfirmed "Pakka!" success screens.

## 8. Print & Record Styles

`@media print` hides navigation, canvas, buttons, dialogs, and optional dubbing controls, outputting crisp ink-on-white typography showing the mutually confirmed wording for archival / PDF saving.
