# PAKKA? pre-judging quality review

Local working tree based on `ffc1c1a` · 27–28 December 2026 · Node 24 · Chromium · synthetic accounts only

## First visit and priorities

| Priority | First visit or code finding | Change and verification |
| --- | --- | --- |
| Critical | The example could generate a counteroffer or supply B's consent. A stale identical proposal could also be treated as agreement. | The example now labels both turns and requires both decisions. Stale proposals fail with 409. Tests checked concurrent proposals, duplicate confirmations and separate final approvals. |
| Critical | A model action could request sending or accepting. The waiting screen could announce delivery before acknowledgement. | The model can draft. It cannot send or accept. A direct command or button sends a reviewed proposal. The delayed-write test checks that the server replies before the UI says “sent.” |
| High | A matching amount could conceal a missing obligation or a different payment schedule. Prior extraction lost a delivery clause in English and Bengali. | Additional checks compare units, timing, tax treatment and obligations. The extractor preserves one-sided delivery evidence. Both previously missed examples were flagged on a fresh live run. Unverified excerpts prevent automatic alignment. |
| High | The tour could obscure the next action. Speech, text and editing competed for space. A dropped socket could leave “Mic live” on screen. | The tour is optional. A single composer gives way to the current decision. Microphone readiness and socket state are checked independently. The interruption test observed the audio track end and switched back to typing. |
| Medium | The receipt repeated metadata, printed source excerpts automatically and pushed printing below the laptop viewport. | The receipt uses the later confirmation time. PDF excerpts are opt-in, with a maximum of 600 characters per side. Printing omits the room code and unfinished translations. Existing receipt tests verify the same ID on both devices. |

The warm illustration, type and shader are preserved. A shared step marker tracks progress. Question, proposal, waiting and resolution transitions use the existing motion system. The ambient field limits pixel count and idle frame rate. With WebGL enabled, one canvas survived home → question → proposal. A forced context loss switched to the fallback. Reduced motion and the disabled-WebGL path were also exercised.

## What ran

| Check | Result and boundary |
| --- | --- |
| Static checks and build | `npm run lint`, `npm run check`, `npm test` (43/43) and `npm run build` passed locally. Tests include real route handlers, file-backed races, invalid input, stale versions, isolation and financial guardrails. |
| Fresh contexts | The stored example, separate approvals, confirmation reset, consent gating, denied microphone, guide failure, exact-text fallback, keyboard focus and Escape passed. The no-disagreement response and interrupted voice socket were simulated. The SDK and UI were real. |
| Two live participants | Two isolated browser contexts used the local server, real Sarvam account previews and comparison, and a typed 105B correction. Invite, QR rendering, private submissions, unauthenticated 401, two locks, refresh during analysis and pending approval, acceptance, next issue, matching receipt IDs, PDF generation, reload and deletion passed. |
| 16 room checks | The real room server handled all writes. A recorded freelancer comparison and scripted guide replies isolated handoff behavior. These covered delayed acknowledgement, receiver departure, rejoining with the seat token, counters, reversed roles, withdrawal, failed send and retry, offline recovery, decline, resolution, final confirmation and the example. |
| Layout and accessibility | All 11 languages passed a horizontal overflow check on the landing page at 1440×900, 1280×720, 390×844 and 320×640. A 390×470 viewport simulated keyboard space. The 390px incoming decision fit. An axe scan found no violations under the selected WCAG A/AA rule tags across nine English views, including the small receipt. The print action fit at 1280×720. Physical devices and screen readers remain untested. |
| PDF inspection | Chromium generated A4 receipts. Text extraction verified both confirmations and the negotiated price. Two additional one-page example PDFs had one identical receipt ID and all six terms, with original excerpts present only when selected. |
| Privacy | The public invitation exposes the optional title and seat state. A participant cannot read the opposite submission before both lock. A seat token stays in the original tab. Service keys remain server-side. The change set and browser bundles were checked for configured secret values. No recordings, room stores, signed URLs or test PDFs are part of the change set. |

## Local live Sarvam checks

| Product | What was observed |
| --- | --- |
| Sarvam 105B | Private interpretations, term extraction, spoken and typed corrections, and the verbatim participant draft. |
| Token Factory | GLM 5.3 Flash audited the extracted table against both sources. All six live sample runs returned an available audit. |
| Prism | Semantic decisions were available on all six sample runs. A separate on-demand clarity check returned a Prism result. |
| Saaras | The synthetic microphone supplied a spoken GST correction. The proposed total was ₹59,000, with two approvals required. |
| Bulbul | Playable speech in the browser and synthetic English voice fixtures. |
| Dictate | A spoken edit was previewed before applying it. |
| Mayura / Sarvam Translate | Hindi comparison and receipt text appeared in the browser. Two earlier runs saw an upstream translation failure. Transient 5xx failures now get one retry per affected chunk, using [Sarvam Translate](https://docs.sarvam.ai/api-reference/text/translate-text) for known source languages. The successful run did not distinguish which model served each chunk. |
| Document AI | A synthetic printed PDF was parsed and the extracted text was reviewed. JPEG, handwriting and large documents were not retested. |
| Voice Agents | Two English synthetic calls received audio and identified the ₹5,000 and ₹6,000 dispute. The ₹5,500 compromise needed manual application and two approvals. The second call reused the microphone recording. No hosted agent configuration changed. |
| Content Studio | An authorized single-speaker preset-voice dub produced playable translated audio. Cloning stayed disabled. |
| Cowork | The follow-up checklist ran only after both confirmations. Progress stays separate from the agreement. |

The exercises above used real services from a local app on 27 December. Final offline browser regressions were repeated on 28 December. The public site, Redis, serverless sealed-link fallback and all-language live matrix were not reverified. Historical results in the README are dated separately.

## Evaluation

The [92 synthetic pairs](../eval/cases.json) have explicit outcomes and rationales. There are 11 direct contradictions, 18 financial risk cases across money, tax and financial categories, 12 missing cases, 12 ambiguity cases, 16 multilingual or code-mixed pairs and 20 aligned outcomes. Groups overlap. The synthetic pairs have reference labels separate from predictions. There was no external adjudication.

| Run | Risk correct | Exact status correct | TP / TN / FP / FN | Precision / recall | Mean / p95 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Offline before](sprint-before.json) | 62/84 | 59/84 | 47 / 15 / 3 / 19 | 94.0% / 71.2% | 0.87 / 2.07 ms |
| [Offline after](sprint-offline.json) | 81/84 | 80/84 | 66 / 15 / 3 / 0 | 95.7% / 100% | 1.28 / 1.90 ms |
| [New frozen holdout](sprint-holdout.json) | 7/8 | 6/8 | 6 / 1 / 1 / 0 | 85.7% / 100% | 7.28 / 37.67 ms |
| [Live sample](sprint-live.json) | 5/6 | 5/6 | 5 / 0 / 1 / 0 | 83.3% / 100% | 946.5 / 1,194 ms |

- The offline comparator sees whole pairs and counts every non-aligned result as a risk. It skips extraction. Its combined binary result was 88/92. The first 84 included 28 previously inspected holdouts. The eight F-series cases were labelled and run after rule changes, with no further tuning against those results.
- The matched run flagged three equivalent phrases (pickup, shipping and revision rounds) for review. T05 called unstated tax treatment missing where the label expected conflict. On the fresh holdout, F05 classified vague expenses as missing and F07 over-flagged equivalent revision wording.
- In the [live sample](sprint-live.md), English had four correct detections and one false alarm on pickup (SE01). The one Bengali case was correctly flagged. MS01 and ML05 were the two prior delivery omissions. These six development cases were selected for diagnosis. There was just one aligned case. The live figures cannot be generalized to every language or to the final deterministic refinements.
- **Usage estimate** for this sprint is about 15 live comparison pipelines including retries across browser runs and exactly six benchmark cases. A normal pipeline uses 105B, a batched Prism request and a GLM audit. Additional calls included private previews, draft interpretation, translations and speech, two voice sessions, one OCR job, one dub and one checklist. No billing counter was available. The full live corpus and ablation were not rerun.

## Reproduce locally

Use Node 24, `npm ci` and `npx playwright install chromium --only-shell`. Run both terminals without Redis/KV environment variables. The synchronization fixture loads a local test room directly. Use the same isolated path in both terminals.

```powershell
# Terminal 1
$env:PAKKA_ROOM_STORE_PATH = '.local/sprint-rooms.json'
npm run build
npm run start -- --hostname 127.0.0.1 --port 3147
```

```powershell
# Terminal 2
$env:PAKKA_ROOM_STORE_PATH = '.local/sprint-rooms.json'
$local = 'http://127.0.0.1:3147'
npm run lint
npm run check
npm test
npm run eval:offline
npx tsx scripts/sprint.ts $local
npx tsx scripts/verify-online-mediation.ts $local
```

The socket simulation skips when voice is unconfigured. The following commands use live credentials and credits. The media test also needs a synthetic `.local/en.wav` from `npm run languages -- en`.

```powershell
npm run eval -- --ids T01,MS01,ML05,S07,A03,SE01 --no-baseline --concurrency 1
npx tsx scripts/sprint.ts $local --live
npm run browser -- $local --cowork
npx tsx --env-file-if-exists=.env.local scripts/guide-voice.ts $local
npm run voice -- $local
npm run media -- $local --dub
```

## Review and release

| Judging area | Estimate | Evidence and remaining risk |
| --- | ---: | --- |
| Functionality | 9/10 | Real synchronized resolution, recovery and PDF export passed. Production storage still needs a smoke test. |
| Sarvam integration | 9/10 | Eleven products were exercised. Translation was intermittent and hosted voice behavior can vary. |
| Usefulness | 9/10 | The GST example exposes a ₹9,000 difference. Source excerpts and two confirmations make the outcome actionable. No field study was conducted. |
| Originality | 9/10 | Independent accounts, versioned proposals, financial checks and explicit consent distinguish the workflow from a chat summary. |
| Polish | 8/10 | The main task is quieter and keyboard-accessible in Chromium. Native-language review, real keyboards and screen readers remain open. |

**Conservative engineering estimate of 44/50.** This is a local release candidate. Remaining work after deployment is a two-device Redis smoke test and a short multilingual media check. A room code does not verify identity. The receipt is an informal record. Long meetings, handwriting and complex multilingual document reconciliation remain outside the tested scope.

The changes span the workspace and mediation components, room and guide API routes, agreement analysis, language strings, speech fallback, browser scripts, tests, evaluation fixtures, screenshots and documentation.
