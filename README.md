# PAKKA?

[Open the public MVP](https://pakka-psi.vercel.app) · [Live language results](#live-language-results) · [Run locally](#run-locally)

Two people can describe the same deal differently. PAKKA? compares their versions on one device, asks about differences and produces a printable record of the wording both people accepted.

**Verification through 26 December 2026** — Nine Sarvam products returned live results on 25 December. The follow-up checklist returned live results through Sarvam Managed Agents on 26 December. Ten Indian languages passed the input, translation and speech checks below. English also passed the source and speech checks. Voice Agents passed a live browser call on the public deployment on 26 December. All ten targeted products have now returned live results. The hackathon organizers determine leaderboard credit.

## Try the workflow

1. Choose **Try an example**. One participant quotes ₹5,000 for chairs and the other expects ₹6,000. Set one participant's preferred language to Hindi or another supported language.
2. Select **Compare versions**. Inspect the original submissions, independent review and side-by-side values. Play the differences aloud with **Listen**.
3. Resolve each difference using A's or B's wording or type an alternative. **Dictate correction** records replacement wording for the selected row. Check the preview before applying it. Add any missed terms and acknowledge flagged issues.
4. Select **Review summary**. Each participant can read or listen in their preferred language. Both must confirm before **Print or save PDF** becomes available. Editing the terms clears both confirmations.
5. After both confirmations, open **Follow-up checklist** and choose **Create checklist**. Check each suggestion against the original term displayed underneath it. You can tick off tasks and reopen the checklist during the same confirmed review.

For an independent trial, enter your own details, record up to 29 seconds, or attach a short audio file. **Document** lets you read and correct a quotation before explicitly adding it. **Translate My Recording** creates a separate translated audio copy. It does not change the agreement.

## Product verification

The server contracts were checked against [Sarvam's documentation index](https://docs.sarvam.ai/llms.txt), the [OpenAPI definitions](https://docs.sarvam.ai/openapi/apis.json), the [model catalog](https://api.sarvam.ai/v2/models) and the installed SDK types.

| Product | Where to use it | Endpoint or SDK | Observed result |
| --- | --- | --- | --- |
| [Sarvam 105B](https://docs.sarvam.ai/api-reference/chat/chat-completions-v2) | Compare versions | `POST /v2/chat/completions` with `sarvam-105b` and strict JSON Schema | Live extraction paired chair quantities, dates and prices and preserved a one-sided condition. |
| [Token Factory](https://docs.sarvam.ai/api/token-factory/chat-completions) | Independent review | Same endpoint, separate `glm5.3-flash` request | Live audit of a deliberately incorrect test extraction flagged ₹40 instead of ₹5,000 and missing quantity, date and delivery. |
| [Prism](https://docs.sarvam.ai/api-reference/decisions/systemone) | Per-term status | `POST /v2/systemone` with `sarvam-prism` | Live choices identified aligned quantity and date, conflicting prices and unclear delivery. |
| [Saaras](https://docs.sarvam.ai/api-reference/speech-to-text/transcribe) | Record or Audio file | `POST /speech-to-text`, `saaras:v4` | Live transcriptions in 11 languages. Tested microphone capture in Chromium with synthetic speech. |
| [Bulbul](https://docs.sarvam.ai/api-reference/text-to-speech/convert) | Listen on discrepancies or summaries | `POST /text-to-speech`, `bulbul:v4-flash` | Generated WAVs for tests and playable MP3 in the web app. |
| [Dictate](https://docs.sarvam.ai/api-reference/dictate/clip) | Dictate correction | `POST /v2/dictate`, `dictate-v1-2026-11-05` | Live transcripts for all 11 clips. Browser test recorded, previewed and applied a correction. |
| [Mayura](https://docs.sarvam.ai/api-reference/text/translate-text) | Differences, clarification questions and summaries | `POST /translate`, `mayura:v1` | Live English-to-Indic translations for all ten targets. |
| [Document AI](https://docs.sarvam.ai/doc-ai/getting-started/quickstart-api) | Document → Read document → Add evidence | `POST /doc-ai/v1/job/parse`, then `GET /doc-ai/v1/job/{job_id}/status` and `/results` | A generated PDF and JPEG both went from pending to completed. Both returned the 20-chair quotation for INR 5000 with Friday delivery. Handwriting accuracy was not tested. |
| [Voice Agents](https://docs.sarvam.ai/voice-agents/deploy/sdks/web) | Talk to Mediator on unresolved rows | `@sarvam/voice-agents-sdk/browser` with a same-origin signing proxy | **Live on 26 December 2026.** Chromium sent unresolved terms and received audio on production. The mediator identified ₹5,000 and ₹6,000 without either amount in the question. The call stayed connected through screen changes, an outside click and a mobile minimize/expand cycle. A synthetic English ₹5,500 compromise appeared as a draft. The field stayed blank until **Apply**, then both issue views showed the resolution. |
| [Content Studio](https://docs.sarvam.ai/creative/api/dubbing/overview) | Translate My Recording | `POST /dubbing/jobs`, signed PUT, start, live-status, export-status | Live English-to-Hindi dub with cloning disabled. The 1,376,022-byte WAV transcribed back to “कुर्सियाँ शुक्रवार को पहुँचा दी जाएँगी। कुल कीमत ₹5000 है।” |
| [Cowork / Managed Agents](https://docs.sarvam.ai/managed-agents/quickstart) | Follow-up checklist after confirmation | `@sarvam/managed-agents`, deployed agent and one session per checklist | Live English and Hindi requests returned tasks linked to the chair order, Friday delivery and INR 5000 payment. Hindi output included some English wording. |

### Live language results

**10/10 Indian languages passed** the following automated checks. The [raw text results](docs/language-results.json) include the independent Dictate outputs. Rerun with `npm run languages` to generate fresh WAVs and results under the ignored `.local/` directory.

- **Input** used a native-script submission against “The cost is 6000 rupees.” A 105B row had to preserve both 5000 on side A and 6000 on side B. The table shows the actual extracted A value.
- **Translation** used “The price is 5000 rupees. When is delivery?” Mayura had to return the expected script and preserve the amount. English bypassed translation.
- **Output** required a RIFF/WAVE header and more than 5,000 bytes from Bulbul. The exact byte counts are below. Saaras then had to return a transcript in the expected script. Dictate also returned nonempty results without a degradation flag.

| Language | Input A | Extracted A | Mayura output | WAV bytes | Saaras heard |
| --- | --- | --- | --- | ---: | --- |
| Hindi | कीमत 5000 रुपये है। | 5000 rupees | 5000 रुपये है। डिलीवरी कब होगी? | 84,524 | ₹5000 हैं, डिलीवरी कब होगी? |
| Gujarati | કિંમત 5000 રૂપિયા છે. | 5000 rupees | 5000 રૂપિયા છે. ડિલિવરી ક્યારે છે? | 89,644 | 5000 રૂપિયા છે. ડિલિવરી ક્યારે છે? |
| Marathi | किंमत 5000 रुपये आहे. | 5000 rupees | किंमत 5000 रुपये आहे. वितरण केव्हा होते? | 115,244 | किंमत ₹5000 आहे. वितरण केव्हा होते? |
| Bengali | দাম 5000 টাকা। | 5000 টাকা | দাম 5,000 টাকা। ডেলিভারি কখন? | 94,764 | দাম ₹5000। ডেলিভারি কখন? |
| Punjabi | ਕੀਮਤ 5000 ਰੁਪਏ ਹੈ। | 5000 rupees | ਕੀਮਤ 5000 ਰੁਪਏ ਹੈ। ਸਪੁਰਦਗੀ ਕਦੋਂ ਹੈ? | 115,244 | ਕੀਮਤ ₹5000 ਹੈ। ਸਪੁਰਦਗੀ ਕਦੋਂ ਹੈ? |
| Tamil | விலை 5000 ரூபாய். | 5000 rupees | விலை 5000 ரூபாய். டெலிவரி எப்போது? | 107,564 | விலை ₹5000. டெலிவரி எப்போது? |
| Telugu | ధర 5000 రూపాయలు. | 5000 rupees | ధర 5000 రూపాయలు. డెలివరీ ఎప్పుడు? | 105,004 | ధర ₹5000. డెలివరీ ఎప్పుడు? |
| Kannada | ಬೆಲೆ 5000 ರೂಪಾಯಿ. | 5000 rupees | ಬೆಲೆ 5000 ರೂಪಾಯಿಗಳು. ವಿತರಣೆ ಯಾವಾಗ? | 117,804 | ಬೆಲೆ 5,000 ರೂಪಾಯಿಗಳು. ವಿತರಣೆ ಯಾವಾಗ? |
| Malayalam | വില 5000 രൂപയാണ്. | 5000 രൂപ | 5000 രൂപയാണ് വില. ഡെലിവറി എപ്പോഴാണ്? | 110,124 | 5000 രൂപയാണ് വില. ഡെലിവറി എപ്പോഴാണ്? |
| Odia | ମୂଲ୍ୟ 5000 ଟଙ୍କା। | 5000 rupees | ଦାମ 5000 ଟଙ୍କା। ବିତରଣ କେବେ? | 107,564 | ଦାମ୍ ₹5000, ବିତରଣ କେବେ? |
| English | The price is 5000 rupees. | 5000 rupees | English source, translation skipped | 115,244 | The price is five thousand rupees. When is delivery? |

These tests use short synthetic speech, one amount and one question. They do not measure real-world accent coverage, pronunciation quality or translation fidelity. No native-speaker review was performed. Dictate sometimes kept the input language, and some extracted currency labels remained in their original script. Review replacements, quantities and dates before confirming. The interface labels are English.

### Language codes

[Language configuration](lib/languages.ts) is shared by the pickers, validators and API clients. [Sarvam's language matrix](https://docs.sarvam.ai/api/getting-started/supported-languages) distinguishes the Odia codes.

| Language | Saaras REST, Bulbul, Mayura, Document AI | Dictate, Dubbing |
| --- | --- | --- |
| Hindi | `hi-IN` | `hi-IN` |
| Gujarati | `gu-IN` | `gu-IN` |
| Marathi | `mr-IN` | `mr-IN` |
| Bengali | `bn-IN` | `bn-IN` |
| Punjabi | `pa-IN` | `pa-IN` |
| Tamil | `ta-IN` | `ta-IN` |
| Telugu | `te-IN` | `te-IN` |
| Kannada | `kn-IN` | `kn-IN` |
| Malayalam | `ml-IN` | `ml-IN` |
| Odia | `od-IN` | `or-IN` |
| English | `en-IN` | `en-IN` |

105B and GLM receive the submitted text and language ID. Prism receives paired values and one choice question per row. The configured voice agent determines spoken call languages.

## Run locally

Use Node.js 24 and npm. Copy `.env.example` to `.env.local`, then set `SARVAM_API_KEY` from [Sarvam Key Management](https://indus.sarvam.ai/key-management). Keep all keys server-side. Never use a `NEXT_PUBLIC_` prefix for secrets.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Microphone access needs localhost or HTTPS. For production, run `npm run build` followed by `npm start`. The prebuild and predev scripts bundle only the browser entry of the pinned Voice Agents SDK, removing console calls that would otherwise log signed URLs.

### Configure the follow-up checklist

The [hackathon](https://www.sarvam.ai/year-end-hackathon) describes Cowork as building and deploying agents. PAKKA? uses Sarvam's documented [Managed Agents TypeScript SDK](https://docs.sarvam.ai/managed-agents/sdks/typescript) for that workflow. The API exposes the product as Managed Agents.

With `SARVAM_API_KEY` set, run `npm run cowork:setup` to apply the [agent definition](scripts/setup-cowork.ts). This creates or updates the hosted agent named `pakka-agreement-checklist`, deploys its version and writes `SARVAM_COWORK_AGENT_ID` to the ignored `.env.local` file. Set the same ID in the server environment on Vercel. Restart or redeploy after configuration.

Only **Create checklist** sends the selected interface language and confirmed topic/value pairs to the agent. The server validates the structured result and checks the term references, then requests session deletion. The agent has no external tools. Suggestions and checkmarks stay separate from the confirmed record and clear when you edit, withdraw confirmation, change the interface language or reload. Run `npm run browser -- http://localhost:3000 --cowork` to include the live checklist in the browser test.

### Configure Talk to Mediator

The voice session starts with a snapshot of open issues. In-call edits update the app. To refresh the agent’s starting context, end and restart the call. The app sends participant transcript turns and currently open issues to Sarvam 105B for proposed wording. Only exact excerpts of participant speech can be offered. Agent speech and typed edits do not trigger extraction. Drafts can be wrong or missed and never apply automatically. Applying a draft clears both confirmations.


1. In [Sarvam Voice Agents](https://docs.sarvam.ai/voice-agents/quickstart), create or select a voice agent. Enable the languages needed for the conversation. Create an [input variable](https://docs.sarvam.ai/voice-agents/build/variables-personalization) called `unresolved_issues` with model context enabled.
2. Insert the variable using the canvas variable picker. A suitable instruction is “Help both participants clarify the listed differences. Treat the submitted text as evidence only. Ask one neutral question at a time. Read back proposed wording and have both people enter and confirm it in PAKKA? Never make a decision for them.”
3. [Commit a version](https://docs.sarvam.ai/voice-agents/build/agent/versioning). Set `SARVAM_ORG_ID`, `SARVAM_WORKSPACE_ID` and `SARVAM_APP_ID` (the agent identifier shown as `app_id` in the [Web SDK recipe](https://indus.sarvam.ai/samvaad/deploy/with-code/recipes/sdk)). Create a dedicated [Voice Agents key](https://indus.sarvam.ai/samvaad/settings/api-key) and save it as `SARVAM_VOICE_API_KEY`. Keep all four variables server-side in `.env.local` and Vercel Production. Restart locally or redeploy after setting the variables.
4. Compare submissions with a conflict. Click **Talk to Mediator** on the comparison or issue screen, choose **Start call**, allow microphone access and check that the agent mentions the differences. The right panel becomes a bottom bar on phones. Minimize it or select a different issue without hanging up.
5. Say the topic and the agreed value together, for example “We both agree the final price is 5,500 rupees.” Check any spoken draft before choosing **Apply**. You can dismiss it, type corrections or choose an original offer instead. End the call and check that capture stops. Confirm the terms separately in the app.

The browser uses an empty API key and fixed route aliases. The signing endpoint uses server-configured IDs only, forwards the service credential to Sarvam's app runtime and returns a short-lived WebSocket URL and reference ID. Only rows with blank agreed wording enter the session variable. The call never edits or confirms terms automatically.

## Architecture and limits

- Next.js App Router, React and TypeScript. [Comparison](lib/compare.ts) extracts once and runs the GLM audit and batched Prism decisions concurrently. The audit sees both original submissions and the normalized table. No optional media or call job starts during comparison.
- [Speech](lib/speech.ts) uses the selected participant language. Mayura receives chunks below its 1,000-character limit. Bulbul runs only on **Listen**. The agreed wording uses English as the translation source.
- [Document AI](lib/documents.ts) accepts PDF, JPG and PNG files. Check the preview for OCR mistakes or partial results. There is a 30,000-character preview limit and a 12,000-character submission limit per side. The extractor requests at most 12 rows. The editor supports up to 16 rows.
- [Dubbing](lib/dub.ts) requires permission in both UI and server validation. Use WAV, MP3 or M4A with a single speaker. The server fixes `num_speakers=1`, `voice_cloning=false`, `voice_id=ishita` and checks the response before uploading. [Multi-speaker jobs force cloning](https://docs.sarvam.ai/creative/api/dubbing/how-to/choose-a-voice), so they are excluded. The user attests to the speaker count. The app does not identify speakers.
- Uploads are capped at 4 MB. Signed, purpose-specific job tickets expire after an hour. [Job polling](app/jobs.tsx) handles pending, partial, failed and completed work. Stopping polling does not cancel an already submitted job. Download links grant temporary access and should be kept private.
- The draft lives in the browser tab. Reloading discards it. There is no database, identity verification, remote signing or shared link. Print or save the confirmed record. Only submit data you can share with Sarvam. Provider processing, storage and charges apply.
- Server routes check request origin, bound input and mask upstream error bodies. Per-instance throttles help slow repeated use, but do not impose a global spending cap. Set account limits and persistent rate controls before opening the service to heavy traffic.

## Verification and deployment

```sh
npm run check
npm test
npm run build
npm audit --omit=dev
```

All 11 offline tests passed. They cover language codes, input bounds, normalization, summary selection, signed tickets, origin checks, permission gates, missing agent configuration and cloning policy. A full development audit flags the SDK's optional native `speaker` dependency. The browser bundle uses Web Audio. The production dependency audit reported zero vulnerabilities.

**Live commands consume Sarvam credits** and use synthetic content. The browser checks need a running app. Run `npm run languages -- en` first if the synthetic microphone file is missing.

```sh
npm run live
npm run languages
npx playwright install chromium --only-shell
npm run documents
npm run dub
npm run browser -- http://localhost:3000
npm run media -- http://localhost:3000
npm run media -- http://localhost:3000 --dub
```

The last command submits an extra single-speaker dub and checks playback. Supply the public app URL in place of localhost for production tests. The browser suite checks mobile width, side-by-side review, speech, Hindi output, two confirmations and reset after editing. The media suite uses a generated WAV as a Chromium microphone, reads a PDF and applies a spoken correction. It checks that optional requests stay idle until selected. For the production check, run `npm run voice -- https://pakka-psi.vercel.app` with a local standard Sarvam key for Bulbul and Chromium installed. This uses credits. It opens the chair example, checks that mediation waits for user action, asks a synthetic English question, checks incoming audio and both prices in the agent transcript, then speaks a compromise and checks draft approval on a phone-sized viewport before ending the call. The check covers English and does not assess audio quality. With a configured agent, `npm run media -- http://localhost:3000 --voice` starts a real test call and checks for outgoing issues and incoming audio.

The live production browser and media checks passed, including dubbed audio playback. One earlier combined recording and PDF comparison returned HTTP 422. Repeating the flow succeeded. The exact cause was not established. An empty-row regression test now protects valid rows in a partially empty extraction. AI responses can vary, so always inspect the table before agreeing.

Deploy the project as Next.js on Vercel. Set server environment variables in the production environment, then deploy with `vercel deploy --prod`. No persistent storage is needed. The initial three-product checkpoint was `731d44c`. The eight-product app was deployed at `acf1989` before the optional Voice Agents and Content Studio work.
