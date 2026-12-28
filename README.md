# PAKKA? — Multilingual Phantom-Agreement Detector

> **Two people leave a conversation confident they agreed. Weeks later, one thought ₹50,000 included GST, the other billed 18% extra, and nobody remembered promising editable source files.**

Each person describes the same deal in their own words. In a live room, neither sees the other's account until both lock. PAKKA? compares the original wording, shows where money or obligations differ and helps both people settle one question at a time. It supports **10 Indian languages plus English**, voice, text and printed quotations.

[Public app](https://pakka-psi.vercel.app) · [Run locally](#setup-and-local-development) · [27–28 December local checks](docs/quality-sprint.md) · [Live evaluation sample](docs/sprint-live.md) · [Earlier language results](docs/language-results.json)

## Try It in 15 Seconds (Judges & Reviewers)

The 27–28 December changes are deployed on the public app at [pakka-psi.vercel.app](https://pakka-psi.vercel.app).

1. Choose **Try an example**. The freelancer example opens a stored comparison. You're playing both parts on one device.
2. Choose **₹50,000 + 18% GST**. The other person expected ₹50,000 all-in. The mediator shows the ₹9,000 difference and the proposed ₹59,000 total. Open **Details** for both original quotes, the calculation and an optional clarity check.
3. Approve the proposed wording first as A, then as B. Choose a version for each remaining question, or type or speak a correction. Review the audit notes, then confirm the final wording separately as each participant. Printing and saving a PDF unlock after both confirmations. Select **Include original excerpts in PDF** to add up to 600 characters per account. Expand a completed receipt translation to print it.
4. To try a real comparison, choose **In person** and take turns on one device. **More examples** opens editable scenarios. Selecting existing options in the stored English example works without a model call. Free-text interpretation, live comparisons, audio and other AI actions use Sarvam.

### Two-Device Blind Room Walkthrough

1. Choose **Online room** and create a room. Anyone with the code can see the optional title. Share the link, QR or code privately. The first person to claim B gets the seat. There is no identity verification.
2. Open the invite on a second device, or choose **Join with code**. Enter accounts independently so one person's wording doesn't shape the other's. Check the interpretation, edit if needed and lock the original words. If the preview fails, review the original directly.
3. Both locks trigger comparison. Choose a version or propose wording. Review your private draft, then tap **Send to Participant B**. The other device can accept, decline in **Details**, or suggest a change. Sending a counteroffer reverses the roles. The sender can withdraw a pending proposal.
4. Confirm the same final version on both devices. A wording change clears approvals. Save the receipt. Reload the original tab to reconnect with its seat token. A fresh browser with just the invite cannot recover a claimed seat.

Live rooms use scoped bearer tokens, polling and versioned server writes. A stale mutation returns HTTP 409. The client refreshes the room before the next decision. On a stateless Vercel instance without Redis, a sealed link carries A's encrypted account to B. B locks before revealing it and both finish together on one device. This fallback has no live synchronization.

### How guidance works

105B interprets the active issue. The server validates the draft, term, participant and version. The UI shows wording before sending and waits for the server before announcing delivery. Sending supports the explicit English reply “Yes, send it” when an online draft is already visible. Acceptance always uses a participant control. The optional Voice Agent receives unresolved terms. Only a participant's transcript can produce a verbatim draft, which requires a tap. A call cannot approve terms. The app stops the session at a handoff.

### Reliability sprint verification (28–29 December 2026)

Commit `fdbb298` hardened extraction, conflict classification, transition stability, and social preview metadata:

- **Extraction & value states:** Added explicit `ValueState` handling (`stated_value`, `explicit_absence`, `flexible_undecided`, `ambiguous`, `unstated`), `temperature: 0` decoding, `coalesceRows()` split-row merging, targeted `recoverMissingEvidence()` checks strictly gated by verbatim `verifyExcerpt()`, a prompt-echo corruption retry guard, and `"unstated"` placeholder clearing.
- **UI & social preview:** Wrapped stage transitions in `.stage-clip` (`overflow: clip`) with `scrollbar-gutter: stable both-edges` to eliminate transient scrollbar shifts; surfaced conflict explanations and specific questions across comparison, mediation, and details views; added the zoomed 1200×630 hero preview image (`/og-preview.png`) with `summary_large_image` Twitter metadata.
- **Verification:** `npm run check`, `npm run lint`, `npm test` (**55/55 passing**, including `test/reliability-regression.test.ts`), `npm run eval:offline` (**92/92** — TP 72, TN 19, FP 1, FN 0, **98.6% precision / 100% recall / 97.8% exact 5-class**), `npm run build`, `scripts/sprint.ts` (5/5), live Bug A/B comparisons, live in-person and two-device online blind room Bug B UI flows, and deployed `/og-preview.png` HTTP 200 verification passed.

### Local verification on 27–28 December 2026

See the [test record, limitations and reproduction steps](docs/quality-sprint.md). The local build exercised all eleven integrations with synthetic material. The [six fresh live comparisons](docs/sprint-live.md) and [offline runs](docs/sprint-offline.json) measure different things. This sprint did not retest the deployed app.

<details>
<summary>Historical production and local verification on 26 December 2026</summary>


- **Offline checks:** `npm run check`, `npm run lint`, `npm test` (**25/25 passing**, including dependent financial recalculation, room CAS concurrency, and 11-language dictionary completeness), `npm run eval:offline`, and `npm run build` passed.
- **Production Redis live sync (`pakka-psi.vercel.app`):** Verified `{"storage":"redis","supportsLiveSync":true}` and passed 10/10 compare-and-set, blind-isolation (both lock orders + simultaneous submit retry), simultaneous `compare`, conflicting edits (`[200, 409]`), concurrent mutual approvals, confirmation reset, stale `409`, reload recovery, matching receipt ID (`PAKKA-3CB4EFD6E9`), and delete→`404` checks (`scripts/verify-prod-redis.ts`).
- **All 11 languages on production (`docs/prod-i18n-results.json`):** Verified **11/11** languages end-to-end against deployed API routes (`account` interpretation, `compare`, typed GST `₹5,900` mediator guide, Mayura translation for 10/10 Indic targets, Bulbul audio, Saaras STT, and Dictate), **55/55** desktop/mobile viewport combinations (`1440×900`, `1366×768`, `390×844`, `360×800`, `320×640`) with zero horizontal overflow, plus all **6 mixed-language online rooms** (`en+hi`, `ta+te`, `gu+mr`, `bn+or`, `ml+kn`, `pa+en`) with independent UI/speaking languages and matching receipt IDs.
- **All 11 Sarvam products on production:** Passed `browser.ts --cowork` (105B, Prism, GLM, Mayura, Bulbul, Cowork), `guide-voice.ts` (Saaras + 105B GST `₹59,000` preview + turn-taking), `voice.ts` (Voice Agents naming both disputed prices + verbatim `₹5,500` compromise + mutual approval), `media.ts --dub --voice` (microphone, Document AI PDF OCR, Dictate correction, Voice Agents, and Content Studio single-speaker preset-voice dubbing with cloning disabled), and `verify-v2.ts` (blind room isolation, 401 gate, QR invite, approvals, reload recovery, WebGL fallback, bilingual receipt).
- **Real bugs caught & fixed during verification:** raised `GET /api/rooms/[id]` polling rate limit (`60 → 120/min`) for shared NATs; added a single retry and `.slice(0, 6)` cap for `account` interpretation (`POST /api/mediation/guide`); fixed `syncFromLiveRoom` so acknowledging independent review notes transitions the remote participant to final confirmation immediately (`last.reviewed !== r.reviewed`); fixed `compare` concurrent `RoomChanged` recovery, `MediatorPanel` scroll selector (`.closest("dialog")`), and `Guide` `send()`/`listen()` abort guard.
- **Pending / operational notes:** `PAKKA_ROOM_SECRET` is not set as a separate Vercel env var — sealed envelopes derive their AES-256-GCM key via HMAC-SHA256 from `SARVAM_API_KEY`. Running `verify-prod-redis.ts` and `verify-v2.ts` back-to-back within the same minute from one IP can trigger a transient `429` on room mutation rate limiting (`40/min`).

</details>

## Application Screenshots

Captured locally on 27 December, using the stored freelancer comparison.

| Home (Desktop) | Home (Mobile 390×844) |
| --- | --- |
| ![PAKKA? desktop home screen](docs/screenshots/home-desktop.png) | ![PAKKA? mobile home screen](docs/screenshots/home-mobile.png) |

| Mediator Question | GST Calculation & Proposed Wording |
| --- | --- |
| ![Guided mediator question for GST disagreement](docs/screenshots/mediator-question.png) | ![GST ₹59,000 calculation and proposed wording](docs/screenshots/gst-proposal.png) |

---

## Why PAKKA? Is More Than a General-Purpose Chatbot

PAKKA? keeps independent accounts, source excerpts and the current proposal together. A suggested term becomes part of the shared record only after both people approve the same wording. The server controls which participant can act and which version they see.

| Problem in Chatbots | How PAKKA? Solves It |
| --- | --- |
| **Anchoring bias** — B reads A's message before answering | **Server-side blind isolation** (role-scoped bearer tokens or AES-256-GCM sealed envelopes) hides both sides until both lock. |
| **LLM arithmetic & tax hallucinations** | **Pure deterministic comparator** ([`lib/analysis.ts`](lib/analysis.ts)) normalizes Indian currency (`₹`, `Rs.`, `INR`, `lakh`, `k`, Indic scripts/digits), percentages, durations, quantities, dates, polarity flips, and computes financial deltas **only** when explicit rates/bases exist. Never invents 18% GST. |
| **Binary aligned/not-aligned guesswork** | **5 explicit semantic states**: `Aligned`, `Conflict`, `Missing`, `Ambiguous`, and `Confirm` (`needs_confirmation`). Missing info is *never* silently treated as agreement. |
| **Single-model blind spots** | **3-model cross-check**: Sarvam 105B extracts canonical facts + verbatim verified excerpts, **Sarvam Prism** judges semantic equivalence & ambiguity, and **Token Factory (GLM 5.3 Flash)** independently audits omissions and errors in parallel. |
| **Unverified quotes** | `verifyExcerpt()` drops any model quote not found verbatim in the participant's original text. |
| **Silent post-approval drift** | **Versioned confirmation state machine**: every edit increments `v1 → v2`, records change history, and immediately clears both confirmations (`409` on stale-version confirmation). |
| **No real proof vs chatbot prose** | **Reproducible 92-case evaluation suite** ([`eval/cases.json`](eval/cases.json)) with a held-out split and a historical 60-case live ablation against Sarvam 105B alone. |

---

## System Architecture

```mermaid
flowchart LR
    subgraph Clients["Two Independent Clients (Desktop / Mobile)"]
        A["Participant A<br/>Voice · Text · PDF/Photo"]
        B["Participant B<br/>Voice · Text · PDF/Photo"]
    end

    subgraph Next["Next.js App Router (Server-Only Credentials)"]
        ROOM["Blind Room Gate<br/>Role Tokens / AES-256-GCM Envelope"]
        DOC["Document AI<br/>(sarvam-vision-v1)"]
        STT["Saaras v4 & Dictate<br/>(11 languages)"]
        EXT["Sarvam 105B<br/>Canonical Extraction + Excerpts"]
        DET["Deterministic Engine<br/>Money · GST · Dates · Polarity · Math"]
        PRISM["Sarvam Prism<br/>Semantic & Ambiguity Decisions"]
        GLM["Token Factory (GLM 5.3 Flash)<br/>Independent Omission & Error Audit"]
        REC["Recheck · Translate · Speak<br/>(Mayura v1 · Bulbul v4 Flash)"]
        OPT["Optional on Request<br/>Voice Agents · Content Studio · Cowork"]
    end

    STORE[("Room Store<br/>Upstash Redis/KV · Local JSON · Stateless Sealed Link")]

    A --> STT & DOC --> ROOM
    B --> STT & DOC --> ROOM
    ROOM <--> STORE
    ROOM -->|"Both locked"| EXT
    EXT --> DET & GLM
    EXT --> PRISM
    DET & PRISM & GLM --> MERGE["Conservative 5-State Merger<br/>(never auto-accepts uncertainty)"]
    MERGE --> REC
    MERGE -->|"Confirmed vN"| OPT
```

---

## Blind Agreement State Machine

```mermaid
stateDiagram-v2
    [*] --> Collecting
    Collecting --> A_Locked: "A locks submission<br/>(hidden server-side)"
    Collecting --> B_Locked: "B locks submission<br/>(hidden server-side)"
    A_Locked --> ReadyToCompare: "B locks submission"
    B_Locked --> ReadyToCompare: "A locks submission"
    ReadyToCompare --> Reviewing: "Compare runs<br/>(105B + Deterministic + Prism + GLM)"
    Reviewing --> Reviewing: "Edit any term<br/>(version++, clear A & B confirmations)"
    Reviewing --> A_Confirmed: "A confirms vN"
    Reviewing --> B_Confirmed: "B confirms vN"
    A_Confirmed --> Confirmed: "B confirms SAME vN"
    B_Confirmed --> Confirmed: "A confirms SAME vN"
    A_Confirmed --> Reviewing: "Any edit → v(N+1)<br/>(confirmations reset)"
    B_Confirmed --> Reviewing: "Any edit → v(N+1)<br/>(confirmations reset)"
    Confirmed --> Reviewing: "Edit terms → v(N+1)<br/>(print & checklist locked)"
    Confirmed --> [*]: "Bilingual Receipt PDF + Optional Cowork Checklist"
```

---

## All 11 Sarvam Products & Meaningful Roles

Service keys stay on the server. The final lock starts comparison. Audio, OCR, translation on the receipt, dubbing, calls and checklists have separate controls. The last column records earlier verification. See [the local run](docs/quality-sprint.md) for this revision.

| # | Product | Where Used | Endpoint / SDK | Observed Verification |
| --- | --- | --- | --- | --- |
| 1 | **[Sarvam 105B](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2)** | Canonical extraction, private account previews, mediated corrections, verbatim call drafts | `POST /v2/chat/completions` (`sarvam-105b`, strict JSON Schema) | Extracted multi-clause freelancer, contractor, and rental deals in 2.3–3.0s; also powers verbatim-only mediator draft extraction. |
| 2 | **[Token Factory](https://docs.sarvam.ai/api/token-factory/chat-completions)** | Independent omission and extraction-error reviewer | `POST /v2/chat/completions` (`glm5.3-flash`) | Flagged omitted clauses (e.g., rent-hike cap, refundability qualifier) and wrong figures; high-severity flags automatically downgrade `aligned` rows to `needs_confirmation`. |
| 3 | **[Sarvam Prism](https://docs.sarvam.ai/api-reference/decisions/systemone)** | Semantic equivalence, conflict & ambiguity classifier + draft clarity re-check | `POST /v2/systemone` (`sarvam-prism`) | Classified extracted terms during the earlier 60-case evaluation. Can also check a draft on request. |
| 4 | **[Saaras v4](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)** | Voice capture & uploaded audio transcription | `POST /speech-to-text` (`saaras:v4`) | Verified live across all 10 Indian languages + English and via Chromium fake-mic capture. |
| 5 | **[Dictate](https://docs.sarvam.ai/api-reference/dictate/clip)** | Spoken replacements during one-at-a-time clarification (human-reviewed preview) | `POST /v2/dictate` (`dictate-v1-2026-11-05`) | Verified live across all 11 languages; preview stays editable before **Apply**. |
| 6 | **[Mayura v1](https://docs.sarvam.ai/api-reference/text/translate-text)** | Translates clarification questions, conflict summaries & bilingual receipts | `POST /translate` (`mayura:v1`, one retry for transient 5xx responses using `sarvam-translate:v1` for known source languages) | Verified live for all 10 Indic target languages (chunked safely under 1,000 chars). |
| 7 | **[Bulbul v4 Flash](https://docs.sarvam.ai/api-reference/text-to-speech/convert)** | Spoken playback on **Listen** for differences & confirmed receipts | `POST /text-to-speech` (`bulbul:v4-flash`) | Generated playable WAVs (all 11 languages) and MP3 audio inside the web UI. |
| 8 | **[Document AI](https://docs.sarvam.ai/doc-ai/getting-started/quickstart-api)** | Quotation PDF / JPG / PNG parsing as preserved editable evidence | `POST /doc-ai/v1/job/parse` (`sarvam-vision-v1`) + polling | Verified PDF and JPEG parsing jobs through completion with human review before adding. |
| 9 | **[Voice Agents](https://docs.sarvam.ai/voice-agents/deploy/sdks/web)** | Optional live neutral mediator seeded with unresolved terms | `@sarvam/voice-agents-sdk/browser` + signing proxy | **Verified live on production (26 Dec 2026):** identified ₹5,000 and ₹6,000 from `unresolved_issues` and drafted a spoken ₹5,500 compromise awaiting manual **Apply**. |
| 10 | **[Content Studio](https://docs.sarvam.ai/creative/api/dubbing/overview)** | Optional single-speaker translated audio copy (separate from agreement) | `POST /dubbing/jobs` (`voice_cloning=false`, `num_speakers=1`) | Verified live English→Hindi dub (1.38 MB WAV) with cloning disabled and permission gate enforced. |
| 11 | **[Cowork / Managed Agents](https://docs.sarvam.ai/managed-agents/quickstart)** | Optional post-confirmation follow-up action checklist linked to term numbers | `@sarvam/managed-agents` | Verified live English & Hindi checklists linked back to confirmed terms; runs only after both confirmations. |

---

## Evaluation Methodology & Genuine Results

The [92 synthetic pairs](eval/cases.json) include 56 development and 36 held-out cases. Labels cover direct contradictions, financial terms, missing information, ambiguous conditions, aligned paraphrases, Indian languages and code mixing. The risk metric treats any status other than aligned as needing review. Exact status also distinguishes conflicts, omissions, ambiguity and uncertain cases.

| 27 December local run | Cases | TP / TN | FP / FN | Precision | Recall | Exact | Mean / p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| [Offline before](docs/sprint-before.json) | 84 | 47 / 15 | 3 / 19 | 94.0% | 71.2% | 59/84 | 0.87 / 2.07 |
| [Offline after](docs/sprint-offline.json) | 84 | 66 / 15 | 3 / 0 | 95.7% | 100% | 80/84 | 1.28 / 1.90 |
| [Additional frozen holdout, offline](docs/sprint-holdout.json) | 8 | 6 / 1 | 1 / 0 | 85.7% | 100% | 6/8 | 7.28 / 37.67 |
| [Live pipeline sample](docs/sprint-live.json) | 6 | 5 / 0 | 1 / 0 | 83.3% | 100% | 5/6 | 946.5 / 1,194 |

The 84-case set includes previously inspected holdouts. Eight new cases were run separately after the rules were fixed. Offline runs compare complete labelled pairs without extraction or cloud models. The live sample used five English cases and one Bengali case, all from development. Both earlier delivery omissions were caught. The single aligned pickup paraphrase was over-flagged. Six cases cannot establish a general accuracy rate.

```sh
npm run eval:offline                                   # All 92 pairs, no credits
npm run eval:offline -- --limit 84                     # Matched comparison set
npm run eval:offline -- --ids F01,F02,F03,F04,F05,F06,F07,F08
npm run eval -- --ids T01,MS01,ML05,S07,A03,SE01 --no-baseline --concurrency 1
```

Reports default to ignored `.local/` paths. Pass `--output docs/name` to save a named run. Only the last command above uses credits.

### Historical full evaluation on 26 December 2026

The following ablation and breakdown cover the original 60 cases only. See the [captured report](docs/eval-report.md) and [raw results](docs/eval-results.json).

### Overall Ablation: PAKKA? v2 vs Sarvam 105B Alone

| Pipeline | Evaluated | Errors | Precision | Recall | F1 | Exact 5-Class | FP | FN | Mean ms | p95 ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **PAKKA? v2** (`105B + deterministic + Prism + GLM audit`) | **60/60** | **0** | **97.7%** | **95.5%** | **96.5%** | **90.0%** | **1** | 2 | **1,013 ms** | **1,468 ms** |
| Sarvam 105B alone (naive single-call baseline) | 59/60 | 1 | 86.3% | 100.0% | 92.6% | 71.2% | 7 | 0 | 1,402 ms | 10,639 ms |

**Key findings from the real ablation:**
- **+18.8 pp exact 5-class accuracy** (`71.2% → 90.0%`): the naive 105B baseline conflated ambiguous clauses and calendar variances with hard contradictions.
- **−86% false positives** (`7 → 1`) and **+11.4 pp precision** (`86.3% → 97.7%`).
- **7.2× faster p95 tail latency** (`10.64s → 1.47s`) and **28% faster mean latency** (`1.40s → 1.01s`).
- **Honest tradeoff:** 105B alone achieved 0 FNs on 59 evaluated cases by over-flagging (7 false alarms on aligned deals), whereas PAKKA? v2 had **2 FNs** (`MS01`, `ML05` where extraction dropped a secondary one-sided delivery phrase).

### Split & Category Breakdown (PAKKA? v2)

| Slice | Evaluated | Precision | Recall | F1 | Exact 5-Class | FP | FN |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **Dev split** | 40/40 | 100.0% | 93.3% | 96.5% | 92.5% | 0 | 2 |
| **Held-out split** | 20/20 | 93.3% | 100.0% | 96.5% | 85.0% | 1 | 0 |
| `monetary` | 10/10 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| `tax` | 6/6 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| `deadline` | 8/8 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| `ambiguous` | 7/7 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| `code_mixed` | 4/4 | 100.0% | 100.0% | 100.0% | 100.0% | 0 | 0 |
| `multilingual` | 11/11 | 100.0% | 87.5% | 93.3% | 81.8% | 0 | 1 |
| `missing` | 7/7 | 100.0% | 85.7% | 92.3% | 57.1% | 0 | 1 |
| `semantic_equiv` | 7/7 | 50.0% | 100.0% | 66.7% | 85.7% | 1 | 0 |

### 10 Indian Languages + English Coverage

Live end-to-end language verification (extraction, Mayura translation, Bulbul TTS WAV, Saaras STT, Dictate) passed **10/10 Indian languages** — see [captured results](docs/language-results.json). Odia uses `od-IN` for Saaras/Bulbul/Mayura/Document AI and `or-IN` for Dictate/Dubbing (`lib/languages.ts`). Note that per-language eval slices in `eval/cases.json` have small sample sizes (1–4 cases per Indic language; `kn` and `pa` had 0 positive cases so precision/recall report `n/a`).

---

## Setup and Local Development

Use **Node.js 24** and npm. Copy `.env.example` to an ignored `.env.local` for live services. Leave optional credentials unset when testing the local example.

| Variable | Required? | Purpose |
| --- | --- | --- |
| `SARVAM_API_KEY` | Yes | Core Sarvam API access (105B, Token Factory, Prism, Saaras, Dictate, Mayura, Bulbul, Doc AI, Dubbing, Cowork). |
| `PAKKA_ROOM_SECRET` | Optional | Dedicated secret for AES-256-GCM sealed room envelopes (falls back to a key derived from `SARVAM_API_KEY`). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) | Optional | Enables **live synced cross-device rooms** on Vercel serverless via Upstash Redis. Without them, local dev uses `.local/rooms.json` and Vercel uses stateless encrypted `#seal=` links. |
| `SARVAM_COWORK_AGENT_ID` | Optional | Created via `npm run cowork:setup` for post-confirmation checklists. |
| `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID`, `SARVAM_APP_ID`, `SARVAM_VOICE_API_KEY` | Optional | Enables live **Talk to Mediator** voice calls. |

```sh
npm ci
npm run dev          # http://localhost:3000 (microphone needs localhost or HTTPS)
```

### Verification Commands

```sh
npm run check        # TypeScript strict typecheck (tsc --noEmit)
npm run lint         # ESLint across app/, lib/, scripts/, test/
npm test             # Offline tests including room isolation, concurrent approvals, and 11-language completeness
npm run build        # Voice bundle + Next.js 16 production build
npm run eval:offline # Offline deterministic evaluation on 92 cases
npx tsx scripts/sprint.ts http://localhost:3000  # Local Chromium with simulated failures
```

Live end-to-end checks (consume Sarvam credits, Chromium via `npx playwright install chromium --only-shell`):
- `npx tsx scripts/sprint.ts http://localhost:3000 --live` runs two isolated browsers through real previews, comparison, a typed proposal, confirmations and PDF export. Use a private local room store as described in the [test record](docs/quality-sprint.md).
- `npm run browser -- http://localhost:3000` — Classic desktop/mobile flow, Hindi, Bulbul audio, confirm & edit-reset
- `npx tsx --env-file-if-exists=.env.local scripts/guide-voice.ts http://localhost:3000` checks the synthetic microphone, GST calculation, populated editor and two approvals.
- `npx tsx scripts/verify-prod-redis.ts https://pakka-psi.vercel.app` — 10-check live Redis CAS, lock order, concurrency, stale `409`, and matching receipt ID verification
- `npx tsx scripts/verify-prod-i18n.ts https://pakka-psi.vercel.app` — 11-language API suite, 11×5 viewport overflow & resilience matrix, and 6 mixed-language Redis rooms
- `npx tsx scripts/verify-v2.ts http://localhost:3000` — Demo picker, GST math, two-context blind room isolation, 401 gate, SVG QR, WebGL fallback, reduced motion, bilingual receipt
- `npm run media -- http://localhost:3000` / `npm run voice -- http://localhost:3000` — Mic, PDF OCR, Dictate, Voice Agents

---

## Privacy & Security Model

- **Room storage.** In-person drafts live in the tab and clear on reload. Server-backed rooms store the submitted words and review state. Unjoined or confirmed rooms expire after six hours, other active rooms after 24 hours without a change, with a 72-hour lifetime cap. Browser tokens live in session storage. Keep invites, tokens, exports and sealed links private. Service-side retention is separate.
- **Server-only credentials:** No `NEXT_PUBLIC_` secrets. Browser voice mediation proxies signed session URLs through `/api/voice/...` with a fixed route allowlist and strips console logs during bundling.
- **Blind room isolation:** Seat tokens are random 24-byte CSPRNG strings stored only as SHA-256 hashes and verified via `timingSafeEqual`. Unauthorized requests return `401`/`403`. Before both parties lock, the opponent's text is omitted from **all** API responses. In sealed-link mode, Participant A's text is compressed and encrypted with **AES-256-GCM** using room/purpose-bound AAD.
- **Explicit media consent:** Audio recording and file uploads display an inline processing disclosure and require explicit action (plus permission attestation for uploaded clips and dubbing). Dubbing enforces `voice_cloning=false`, `num_speakers=1`, preset voice `ishita`, and magic-byte verification (4 MB cap).
- **Scoped expiring job tickets:** Document AI and Dubbing job references are HMAC-signed with 1-hour expiry and purpose scoping.
- **Resilient isolation of optional integrations:** Missing or failing Voice Agents, Cowork, Dubbing, GLM audit, or Prism checks **never** block the core agreement comparison, editing, confirmation, or PDF receipt workflow. Degraded checks surface honest banners rather than silent success.
- **Request hygiene:** Origin validation (handling malformed origins safely), per-instance rate limiting, security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`), masked upstream error bodies, and request timeouts.

---

## Known Limitations

- **Not legal advice or a binding contract:** PAKKA? produces an informal shared agreement record with version, timestamp, and SHA-256 receipt fingerprint (`PAKKA-XXXXXXXXXX`). It is **not** a legally certified contract, notarized deed, stamp-duty instrument, or verified e-signature.
- **Model variance.** Review the original accounts. The earlier live evaluation missed two one-sided delivery clauses. The new sample recovered both and over-flagged a pickup paraphrase. The deterministic rules can still confuse missing information with ambiguity.
- **Language coverage.** All eleven UI languages are available. Some extracted, audit or error text may appear in English. Translation can fail and per-language samples are small. These checks cannot establish native-speaker quality.
- **Scope.** The prototype handles short accounts and reviewed extracts from files up to 4 MB. Reconciling long meetings, complex document bundles and multiple speakers across languages is future work.
- **Stateless serverless room mode:** When neither `KV_REST_API_URL` nor `UPSTASH_REDIS_REST_URL` is configured in Vercel, two-device blind rooms fall back to encrypted `#seal=` handoff links rather than background polling. Very long sealed documents (>2.6 KB compressed) disable QR rendering and instruct users to use **Copy link**.
- **Per-instance throttling:** In-memory rate limits slow casual abuse but do not enforce a global spending cap across serverless instances.
- **Optional handwriting OCR:** Document AI was tested on synthetic printed PDFs and JPEGs; messy handwriting accuracy has not been benchmarked.

---

## Technologies Used

![Next.js 16](https://img.shields.io/badge/Next.js_16-172A40?style=for-the-badge&logo=nextdotjs&logoColor=F7F3EA)
![React 19](https://img.shields.io/badge/React_19-2C5B7E?style=for-the-badge&logo=react&logoColor=F7F3EA)
![TypeScript](https://img.shields.io/badge/TypeScript_5.9-2C5B7E?style=for-the-badge&logo=typescript&logoColor=F7F3EA)
![Sarvam AI](https://img.shields.io/badge/Sarvam_AI_(11_Products)-7A5010?style=for-the-badge&logoColor=F7F3EA)
![Zod](https://img.shields.io/badge/Zod_4-355943?style=for-the-badge&logo=zod&logoColor=F7F3EA)
![WebGL](https://img.shields.io/badge/WebGL_Shader-719DBE?style=for-the-badge&logo=webgl&logoColor=172A40)
![Motion](https://img.shields.io/badge/Motion-EFB868?style=for-the-badge&logoColor=172A40)
![Playwright](https://img.shields.io/badge/Playwright-527C63?style=for-the-badge&logo=playwright&logoColor=F7F3EA)
![AES-256-GCM](https://img.shields.io/badge/AES--256--GCM-B8493E?style=for-the-badge&logoColor=F7F3EA)
![QR Code SVG](https://img.shields.io/badge/Inline_SVG_QR-172A40?style=for-the-badge&logoColor=F7F3EA)

---

*Built with care for the Sarvam AI Year-End Hackathon — Open Initiative Track.*

Every day across India, freelancers, shopkeepers, landlords, tenants, contractors, and families shake hands on deals that feel completely clear in the moment — and quietly fall apart weeks later because two honest people heard two slightly different promises in different languages. **PAKKA?** exists for that quiet, human moment right before saying yes: slowing things down just enough so both voices are truly heard, neither side is caught off guard, and *“pakka”* means the exact same thing to both people.
