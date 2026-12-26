# PAKKA? — Multilingual Phantom-Agreement Detector

> **Two people leave a conversation confident they agreed. Weeks later, one thought ₹50,000 included GST, the other billed 18% extra, and nobody remembered promising editable source files.**

**PAKKA?** catches *phantom agreements* before anyone says yes. Each party shares what they think the deal is — by voice, text, or quotation PDF, across **10 Indian languages plus English** — **blindly and separately**. In live rooms, the server withholds both accounts from the other person until both are locked. In person, participants take turns on a shared device. Only then does PAKKA? surface exact contradictions, missing clauses, ambiguous phrasing, grounded financial impact math, one-question-at-a-time clarification, and a bilingual versioned receipt.

[Open Live App (`pakka-psi.vercel.app`)](https://pakka-psi.vercel.app) · [Evaluation Report](docs/eval-report.md) · [Raw Eval JSON](docs/eval-results.json) · [Language Results](docs/language-results.json) · [Run Locally](#setup-and-local-development)

---

## Try It in 15 Seconds (Judges & Reviewers)

No account, signup, or second device required:

1. Open **[pakka-psi.vercel.app](https://pakka-psi.vercel.app)** (or `http://localhost:3000` locally).
2. Choose **Try an example**. The first disagreement comes from the labelled freelancer snapshot recorded on 26 December 2026.
3. Say or type “We agreed on fifty thousand plus eighteen percent GST.” Review the proposed wording and ₹59,000 total. Take turns approving as A and B. A proposal never counts as consent.
4. **Edit** opens the proposed wording, both source excerpts, alternatives, math, Dictate and the clarity check. **All terms** opens the full comparison, evidence, change history and live rerun. **More examples** opens the editable freelancer, contractor and rental scenarios.
5. Resolve the remaining differences, review any independent audit notes, then approve the final version separately and print or save the receipt.

### Two-Device Blind Room Walkthrough

1. Choose **Online room** and create a room. The optional title is public to anyone with the invite code. Send the invitation privately.
   - **Live synced mode** (when Redis/KV or local server storage is active): generates a room code + shareable link + inline SVG QR code with real-time polling and role-scoped bearer tokens.
   - **Encrypted sealed link mode** (automatic on stateless serverless deployments without a database): encrypts Participant A's locked submission with **AES-256-GCM** inside the shareable `#seal=...` URL/QR so zero plaintext is readable until Participant B submits and locks theirs.
2. Open the invite link, scan its QR code, or enter the code in **Join with code** on a second device. Each participant reviews an interpretation of only their own input and explicitly locks their original words. The first person who claims the second seat gets it. There is no identity verification.
3. After both locks, the server compares both accounts. For live rooms each device approves only its own side. A new proposal replaces earlier approvals and clears final confirmations. The second approval applies the term. Conflicting writes return HTTP 409 and the client polls for the latest state.
4. Approve the final version from both devices. Reload in the original tab to reconnect with a session token. A sealed link has no shared state, so participants finish review and approval together on the recipient’s device.

### How guidance works

The guide uses the existing Sarvam 105B structured-output pipeline to route speech and text into a small set of actions. The model can propose wording or request navigation. Locking, approving, dismissing and confirming require explicit user actions. The deterministic controller in `lib/resolution.ts` validates changes and recalculates dependent financial previews. The optional live Voice Agent still receives only unresolved terms. Its **Apply** button puts a verbatim spoken draft up for approval.

---

### Production & local verification on 26 December 2026

- **Offline checks:** `npm run check`, `npm run lint`, `npm test` (**25/25 passing**, including dependent financial recalculation, room CAS concurrency, and 11-language dictionary completeness), `npm run eval:offline`, and `npm run build` passed.
- **Production Redis live sync (`pakka-psi.vercel.app`):** Verified `{"storage":"redis","supportsLiveSync":true}` and passed 10/10 compare-and-set, blind-isolation (both lock orders + simultaneous submit retry), simultaneous `compare`, conflicting edits (`[200, 409]`), concurrent mutual approvals, confirmation reset, stale `409`, reload recovery, matching receipt ID (`PAKKA-3CB4EFD6E9`), and delete→`404` checks (`scripts/verify-prod-redis.ts`).
- **All 11 languages on production (`docs/prod-i18n-results.json`):** Verified **11/11** languages end-to-end against deployed API routes (`account` interpretation, `compare`, typed GST `₹5,900` mediator guide, Mayura translation for 10/10 Indic targets, Bulbul audio, Saaras STT, and Dictate), **55/55** desktop/mobile viewport combinations (`1440×900`, `1366×768`, `390×844`, `360×800`, `320×640`) with zero horizontal overflow, plus all **6 mixed-language online rooms** (`en+hi`, `ta+te`, `gu+mr`, `bn+or`, `ml+kn`, `pa+en`) with independent UI/speaking languages and matching receipt IDs.
- **All 11 Sarvam products on production:** Passed `browser.ts --cowork` (105B, Prism, GLM, Mayura, Bulbul, Cowork), `guide-voice.ts` (Saaras + 105B GST `₹59,000` preview + turn-taking), `voice.ts` (Voice Agents naming both disputed prices + verbatim `₹5,500` compromise + mutual approval), `media.ts --dub --voice` (microphone, Document AI PDF OCR, Dictate correction, Voice Agents, and Content Studio single-speaker preset-voice dubbing with cloning disabled), and `verify-v2.ts` (blind room isolation, 401 gate, QR invite, approvals, reload recovery, WebGL fallback, bilingual receipt).
- **Real bugs caught & fixed during verification:** raised `GET /api/rooms/[id]` polling rate limit (`60 → 120/min`) for shared NATs; added a single retry and `.slice(0, 6)` cap for `account` interpretation (`POST /api/mediation/guide`); fixed `syncFromLiveRoom` so acknowledging independent review notes transitions the remote participant to final confirmation immediately (`last.reviewed !== r.reviewed`); fixed `compare` concurrent `RoomChanged` recovery, `MediatorPanel` scroll selector (`.closest("dialog")`), and `Guide` `send()`/`listen()` abort guard.
- **Pending / operational notes:** `PAKKA_ROOM_SECRET` is not set as a separate Vercel env var — sealed envelopes derive their AES-256-GCM key via HMAC-SHA256 from `SARVAM_API_KEY`. Running `verify-prod-redis.ts` and `verify-v2.ts` back-to-back within the same minute from one IP can trigger a transient `429` on room mutation rate limiting (`40/min`).

## Application Screenshots

| Home (Desktop) | Home (Mobile 390×844) |
| --- | --- |
| ![PAKKA? desktop home screen](docs/screenshots/home-desktop.png) | ![PAKKA? mobile home screen](docs/screenshots/home-mobile.png) |

| Mediator Question | GST Calculation & Proposed Wording |
| --- | --- |
| ![Guided mediator question for GST disagreement](docs/screenshots/mediator-question.png) | ![GST ₹59,000 calculation and proposed wording](docs/screenshots/gst-proposal.png) |

| Mutual Approval (Waiting on B) | Two-Device Sync (Participant B) |
| --- | --- |
| ![Mutual approval waiting for Participant B](docs/screenshots/mutual-approval.png) | ![Participant B seeing synced ₹59,000 proposal](docs/screenshots/two-device-sync.png) |

| Online Room Invitation & QR Code | Private Account Review |
| --- | --- |
| ![Online room share screen with offline SVG QR code](docs/screenshots/blind-room-qr.png) | ![Private account interpretation before locking](docs/screenshots/private-account.png) |

| Participant B Blind Entry | Multilingual Mediation (Tamil) |
| --- | --- |
| ![Participant B blind join screen with Participant A hidden](docs/screenshots/blind-room-join-b.png) | ![Tamil guided mediation screen with GST notation preserved](docs/screenshots/multilingual-mediation.png) |

| Interactive Judge Demo (3 Editable Scenarios) | Comparison with Excerpts & Grounded GST Math |
| --- | --- |
| ![Interactive demo picker with 3 editable scenarios](docs/screenshots/demo-picker.png) | ![Freelancer GST conflict comparison with expanded math and excerpts](docs/screenshots/comparison-freelancer.png) |

| Detailed Term Editor | Mobile Mediator (390×844) |
| --- | --- |
| ![One-at-a-time clarification screen with GST financial impact](docs/screenshots/clarify-gst.png) | ![Mobile comparison view at 390px width](docs/screenshots/comparison-mobile.png) |

| Bilingual Confirmed Agreement Receipt (Version, ID, Timestamp & Disclaimer) |
| --- |
| ![Confirmed bilingual Hindi and English agreement receipt](docs/screenshots/receipt-bilingual.png) |

---

## Why PAKKA? Is More Than a General-Purpose Chatbot

A general-purpose LLM chat lets one person summarize what *they* think happened and cheerfully replies *"Great, you're aligned!"* — missing silent omissions, anchoring Participant B on Participant A's wording, guessing ambiguous tax math, and producing unversioned prose nobody actually signed off on.

| Problem in Chatbots | How PAKKA? Solves It |
| --- | --- |
| **Anchoring bias** — B reads A's message before answering | **Server-side blind isolation** (role-scoped bearer tokens or AES-256-GCM sealed envelopes) hides both sides until both lock. |
| **LLM arithmetic & tax hallucinations** | **Pure deterministic comparator** ([`lib/analysis.ts`](lib/analysis.ts)) normalizes Indian currency (`₹`, `Rs.`, `INR`, `lakh`, `k`, Indic scripts/digits), percentages, durations, quantities, dates, polarity flips, and computes financial deltas **only** when explicit rates/bases exist. Never invents 18% GST. |
| **Binary aligned/not-aligned guesswork** | **5 explicit semantic states**: `Aligned`, `Conflict`, `Missing`, `Ambiguous`, and `Confirm` (`needs_confirmation`). Missing info is *never* silently treated as agreement. |
| **Single-model blind spots** | **3-model cross-check**: Sarvam 105B extracts canonical facts + verbatim verified excerpts, **Sarvam Prism** judges semantic equivalence & ambiguity, and **Token Factory (GLM 5.3 Flash)** independently audits omissions and errors in parallel. |
| **Unverified quotes** | `verifyExcerpt()` drops any model quote not found verbatim in the participant's original text. |
| **Silent post-approval drift** | **Versioned confirmation state machine**: every edit increments `v1 → v2`, records change history, and immediately clears both confirmations (`409` on stale-version confirmation). |
| **No real proof vs chatbot prose** | **Reproducible 60-case evaluation suite** ([`eval/cases.json`](eval/cases.json)) with held-out split and live ablation against Sarvam 105B alone. |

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

Every integration is user-triggered, server-authenticated, and serves a concrete role in the agreement lifecycle (zero decorative API calls).

| # | Product | Where Used | Endpoint / SDK | Observed Verification |
| --- | --- | --- | --- | --- |
| 1 | **[Sarvam 105B](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2)** | Canonical extraction, private account previews, mediated corrections, verbatim call drafts | `POST /v2/chat/completions` (`sarvam-105b`, strict JSON Schema) | Extracted multi-clause freelancer, contractor, and rental deals in 2.3–3.0s; also powers verbatim-only mediator draft extraction. |
| 2 | **[Token Factory](https://docs.sarvam.ai/api/token-factory/chat-completions)** | Independent two-pass omission & extraction-error reviewer | `POST /v2/chat/completions` (`glm5.3-flash`) | Flagged omitted clauses (e.g., rent-hike cap, refundability qualifier) and wrong figures; high-severity flags automatically downgrade `aligned` rows to `needs_confirmation`. |
| 3 | **[Sarvam Prism](https://docs.sarvam.ai/api-reference/decisions/systemone)** | Semantic equivalence, conflict & ambiguity classifier + draft clarity re-check | `POST /v2/systemone` (`sarvam-prism`) | Paired with deterministic rules across 60 eval cases (97.7% precision, 100% on ambiguous & semantic conflicts) and re-checks edited wording. |
| 4 | **[Saaras v4](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe)** | Voice capture & uploaded audio transcription | `POST /speech-to-text` (`saaras:v4`) | Verified live across all 10 Indian languages + English and via Chromium fake-mic capture. |
| 5 | **[Dictate](https://docs.sarvam.ai/api-reference/dictate/clip)** | Spoken replacements during one-at-a-time clarification (human-reviewed preview) | `POST /v2/dictate` (`dictate-v1-2026-11-05`) | Verified live across all 11 languages; preview stays editable before **Apply**. |
| 6 | **[Mayura v1](https://docs.sarvam.ai/api-reference/text/translate-text)** | Translates clarification questions, conflict summaries & bilingual receipts | `POST /translate` (`mayura:v1`) | Verified live for all 10 Indic target languages (chunked safely under 1,000 chars). |
| 7 | **[Bulbul v4 Flash](https://docs.sarvam.ai/api-reference/text-to-speech/convert)** | Spoken playback on **Listen** for differences & confirmed receipts | `POST /text-to-speech` (`bulbul:v4-flash`) | Generated playable WAVs (all 11 languages) and MP3 audio inside the web UI. |
| 8 | **[Document AI](https://docs.sarvam.ai/doc-ai/getting-started/quickstart-api)** | Quotation PDF / JPG / PNG parsing as preserved editable evidence | `POST /doc-ai/v1/job/parse` (`sarvam-vision-v1`) + polling | Verified PDF and JPEG parsing jobs through completion with human review before adding. |
| 9 | **[Voice Agents](https://docs.sarvam.ai/voice-agents/deploy/sdks/web)** | Optional live neutral mediator seeded with unresolved terms | `@sarvam/voice-agents-sdk/browser` + signing proxy | **Verified live on production (26 Dec 2026):** identified ₹5,000 and ₹6,000 from `unresolved_issues` and drafted a spoken ₹5,500 compromise awaiting manual **Apply**. |
| 10 | **[Content Studio](https://docs.sarvam.ai/creative/api/dubbing/overview)** | Optional single-speaker translated audio copy (separate from agreement) | `POST /dubbing/jobs` (`voice_cloning=false`, `num_speakers=1`) | Verified live English→Hindi dub (1.38 MB WAV) with cloning disabled and permission gate enforced. |
| 11 | **[Cowork / Managed Agents](https://docs.sarvam.ai/managed-agents/quickstart)** | Optional post-confirmation follow-up action checklist linked to term numbers | `@sarvam/managed-agents` | Verified live English & Hindi checklists linked back to confirmed terms; runs only after both confirmations. |

---

## Evaluation Methodology & Genuine Results

We created an independently labelled **60-case evaluation suite** ([`eval/cases.json`](eval/cases.json)) split strictly into **40 dev cases** and **20 held-out cases**, spanning monetary contradictions, Indian numbering (`₹1,20,000` vs `₹1.5 lakh`), GST traps, deadline/calendar variance (`1 month` vs `30 days`), missing clauses, ambiguous wording, semantic equivalence, **all 10 Indian languages**, and **code-mixed speech** (Hinglish, Tanglish, Benglish).

Reproduce anytime with:

```sh
npm run eval:offline                                    # Fast deterministic-only baseline (0 credits)
npm run eval -- --split all --concurrency 2             # Full live PAKKA? v2 + 105B ablation
npm run eval -- --split all --baseline-only --concurrency 1  # Fair rate-limit-free baseline run
```

All figures below come verbatim from **[`docs/eval-report.md`](docs/eval-report.md)** and **[`docs/eval-results.json`](docs/eval-results.json)** (captured **2026-12-26** — **zero fabricated metrics**):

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

Requires **Node.js 24** and `npm`. Copy `.env.example` to `.env.local` and configure:

| Variable | Required? | Purpose |
| --- | --- | --- |
| `SARVAM_API_KEY` | Yes | Core Sarvam API access (105B, Token Factory, Prism, Saaras, Dictate, Mayura, Bulbul, Doc AI, Dubbing, Cowork). |
| `PAKKA_ROOM_SECRET` | Optional | Dedicated secret for AES-256-GCM sealed room envelopes (falls back to a key derived from `SARVAM_API_KEY`). |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` (or `UPSTASH_REDIS_REST_*`) | Optional | Enables **live synced cross-device rooms** on Vercel serverless via Upstash Redis (24h TTL). Without them, local dev uses `.local/rooms.json` and Vercel uses stateless encrypted `#seal=` links. |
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
npm test             # 25 offline tests including room isolation, concurrent approvals, and 11-language completeness
npm run build        # Voice bundle + Next.js 16 production build
npm run eval:offline # Offline deterministic evaluation on 60 cases
```

Live end-to-end checks (consume Sarvam credits, Chromium via `npx playwright install chromium --only-shell`):
- `npm run eval -- --split all --concurrency 2` — Full 60-case live eval & 105B ablation
- `npm run browser -- http://localhost:3000` — Classic desktop/mobile flow, Hindi, Bulbul audio, confirm & edit-reset
- `npx tsx --env-file-if-exists=.env.local scripts/guide-voice.ts http://localhost:3000` checks the synthetic microphone, GST calculation, populated editor and two approvals.
- `npx tsx scripts/verify-prod-redis.ts https://pakka-psi.vercel.app` — 10-check live Redis CAS, lock order, concurrency, stale `409`, and matching receipt ID verification
- `npx tsx scripts/verify-prod-i18n.ts https://pakka-psi.vercel.app` — 11-language API suite, 11×5 viewport overflow & resilience matrix, and 6 mixed-language Redis rooms
- `npx tsx scripts/verify-v2.ts http://localhost:3000` — Demo picker, GST math, clarity check, two-context blind room isolation, 401 gate, SVG QR, WebGL fallback, reduced motion, bilingual receipt
- `npm run media -- http://localhost:3000` / `npm run voice -- http://localhost:3000` — Mic, PDF OCR, Dictate, Voice Agents

---

## Privacy & Security Model

- **Server-only credentials:** No `NEXT_PUBLIC_` secrets. Browser voice mediation proxies signed session URLs through `/api/voice/...` with a fixed route allowlist and strips console logs during bundling.
- **Blind room isolation:** Seat tokens are random 24-byte CSPRNG strings stored only as SHA-256 hashes and verified via `timingSafeEqual`. Unauthorized requests return `401`/`403`. Before both parties lock, the opponent's text is omitted from **all** API responses. In sealed-link mode, Participant A's text is compressed and encrypted with **AES-256-GCM** using room/purpose-bound AAD.
- **Explicit media consent:** Audio recording and file uploads display an inline processing disclosure and require explicit action (plus permission attestation for uploaded clips and dubbing). Dubbing enforces `voice_cloning=false`, `num_speakers=1`, preset voice `ishita`, and magic-byte verification (4 MB cap).
- **Scoped expiring job tickets:** Document AI and Dubbing job references are HMAC-signed with 1-hour expiry and purpose scoping.
- **Resilient isolation of optional integrations:** Missing or failing Voice Agents, Cowork, Dubbing, GLM audit, or Prism checks **never** block the core agreement comparison, editing, confirmation, or PDF receipt workflow. Degraded checks surface honest banners rather than silent success.
- **Request hygiene:** Origin validation (handling malformed origins safely), per-instance rate limiting, security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy`), masked upstream error bodies, and request timeouts.

---

## Known Limitations

- **Not legal advice or a binding contract:** PAKKA? produces an informal shared agreement record with version, timestamp, and SHA-256 receipt fingerprint (`PAKKA-XXXXXXXXXX`). It is **not** a legally certified contract, notarized deed, stamp-duty instrument, or verified e-signature.
- **LLM extraction variance:** In our 60-case evaluation, 2 single-sentence missing-clause cases (`MS01`, `ML05`) were occasionally omitted during extraction. Always review the original accounts and audit notes before confirming.
- **100% UI localization across 11 languages:** All interface strings live in strongly typed dictionaries (`lib/ui.ts`, `lib/ui-extra.ts`, `lib/guide-ui.ts`, `lib/dialog-ui.ts`, `lib/dialog-ui-north.ts`, `lib/dialog-ui-south.ts`), with live dynamic mediator questions translated via Mayura while canonical terms, numbers, `%`, dates, and GST notation remain intact.
- **Small per-language Indic evaluation slices:** The 60-case eval covers all 10 Indian languages plus code-mixed speech, but several languages have only 1–2 test cases each; native-speaker audits and larger noisy real-world audio benchmarks are future work.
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
