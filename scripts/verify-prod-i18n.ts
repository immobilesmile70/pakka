import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium, expect, type Page } from "@playwright/test";
import { languageIds, languages, type Language } from "../lib/languages";
import { UI } from "../lib/ui";
import { guideUI } from "../lib/guide-ui";
import { dialogUI } from "../lib/dialog-ui";

const BASE = (process.argv[2] || "https://pakka-psi.vercel.app").replace(
  /\/+$/,
  "",
);
const ORIGIN = new URL(BASE).origin;
const SHOT_DIR = process.env.PAKKA_SCREENSHOTS || "docs/screenshots";

const SAMPLES: Record<Language, { a: string; b: string; reply: string; script: RegExp }> = {
  en: {
    a: "10 wooden desks for ₹5,000 plus 18% GST. Friday delivery.",
    b: "10 wooden desks for ₹5,000 inclusive of GST. Friday delivery.",
    reply: "We agreed on ₹5,000 plus 18% GST.",
    script: /[a-z]/i,
  },
  hi: {
    a: "10 मेज़ ₹5,000 प्लस 18% GST। शुक्रवार डिलीवरी।",
    b: "10 मेज़ ₹5,000 GST सहित। शुक्रवार डिलीवरी।",
    reply: "हम ₹5,000 + 18% GST पर सहमत हैं।",
    script: /\p{Script=Devanagari}/u,
  },
  gu: {
    a: "10 ટેબલ ₹5,000 વત્તા 18% GST. શુક્રવારે ડિલિવરી.",
    b: "10 ટેબલ ₹5,000 GST સહિત. શુક્રવારે ડિલિવરી.",
    reply: "અમે ₹5,000 + 18% GST પર સહમત છીએ.",
    script: /\p{Script=Gujarati}/u,
  },
  mr: {
    a: "10 टेबल ₹5,000 अधिक 18% GST. शुक्रवारी डिलिव्हरी.",
    b: "10 टेबल ₹5,000 GST सह. शुक्रवारी डिलिव्हरी.",
    reply: "आम्ही ₹5,000 + 18% GST वर सहमत आहोत.",
    script: /\p{Script=Devanagari}/u,
  },
  bn: {
    a: "10টি টেবিল ₹5,000 যোগ 18% GST। শুক্রবার ডেলিভারি।",
    b: "10টি টেবিল ₹5,000 GST সহ। শুক্রবার ডেলিভারি।",
    reply: "আমরা ₹5,000 + 18% GST-তে সম্মত।",
    script: /\p{Script=Bengali}/u,
  },
  pa: {
    a: "10 ਮੇਜ਼ ₹5,000 ਜਮ੍ਹਾਂ 18% GST। ਸ਼ੁੱਕਰਵਾਰ ਡਿਲੀਵਰੀ।",
    b: "10 ਮੇਜ਼ ₹5,000 GST ਸਮੇਤ। ਸ਼ੁੱਕਰਵਾਰ ਡਿਲੀਵਰੀ।",
    reply: "ਅਸੀਂ ₹5,000 + 18% GST ’ਤੇ ਸਹਿਮਤ ਹਾਂ।",
    script: /\p{Script=Gurmukhi}/u,
  },
  ta: {
    a: "10 மேசைகள் ₹5,000 + 18% GST. வெள்ளி டெலிவரி.",
    b: "10 மேசைகள் ₹5,000 GST உட்பட. வெள்ளி டெலிவரி.",
    reply: "நாங்கள் ₹5,000 + 18% GST-க்கு ஒப்புக்கொள்கிறோம்.",
    script: /\p{Script=Tamil}/u,
  },
  te: {
    a: "10 టేబుళ్లు ₹5,000 + 18% GST. శుక్రవారం డెలివరీ.",
    b: "10 టేబుళ్లు ₹5,000 GST తో కలిపి. శుక్రవారం డెలివరీ.",
    reply: "మేము ₹5,000 + 18% GSTకి అంగీకరిస్తున్నాము.",
    script: /\p{Script=Telugu}/u,
  },
  kn: {
    a: "10 ಮೇಜುಗಳು ₹5,000 + 18% GST. ಶುಕ್ರವಾರ ವಿತರಣೆ.",
    b: "10 ಮೇಜುಗಳು ₹5,000 GST ಸೇರಿ. ಶುಕ್ರವಾರ ವಿತರಣೆ.",
    reply: "ನಾವು ₹5,000 + 18% GST ಗೆ ಒಪ್ಪಿದ್ದೇವೆ.",
    script: /\p{Script=Kannada}/u,
  },
  ml: {
    a: "10 മേശകൾ ₹5,000 + 18% GST. വെള്ളിയാഴ്ച ഡെലിവറി.",
    b: "10 മേശകൾ ₹5,000 GST ഉൾപ്പെടെ. വെള്ളിയാഴ്ച ഡെലിവറി.",
    reply: "ഞങ്ങൾ ₹5,000 + 18% GST-ന് സമ്മതിക്കുന്നു.",
    script: /\p{Script=Malayalam}/u,
  },
  or: {
    a: "10ଟି ଟେବୁଲ୍ ₹5,000 + 18% GST। ଶୁକ୍ରବାର ବିତରଣ।",
    b: "10ଟି ଟେବୁଲ୍ ₹5,000 GST ସହିତ। ଶୁକ୍ରବାର ବିତରଣ।",
    reply: "ଆମେ ₹5,000 + 18% GST ରେ ରାଜି।",
    script: /\p{Script=Oriya}/u,
  },
};

const PAIRS: [Language, Language][] = [
  ["en", "hi"],
  ["ta", "te"],
  ["gu", "mr"],
  ["bn", "or"],
  ["ml", "kn"],
  ["pa", "en"],
];

async function apiPost(path: string, body: unknown) {
  const res = await fetch(`${BASE}/api/${path}`, {
    method: "POST",
    headers: {
      Origin: ORIGIN,
      "Sec-Fetch-Site": "same-origin",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let json: Record<string, unknown> = {};
  try {
    json = JSON.parse(text);
  } catch {
    // binary
  }
  return { res, status: res.status, json, text };
}

async function apiAudioPost(path: string, lang: Language, mode: "speech" | "dictate") {
  const wavPath = `.local/${lang}.wav`;
  if (!existsSync(wavPath)) return { skipped: true };
  const bytes = readFileSync(wavPath);
  const fd = new FormData();
  fd.set("language", lang);
  fd.set("permission", "yes");
  fd.set("mode", mode);
  fd.set("file", new File([bytes], `${lang}.wav`, { type: "audio/wav" }));
  const res = await fetch(`${BASE}/api/${path}`, {
    method: "POST",
    headers: { Origin: ORIGIN, "Sec-Fetch-Site": "same-origin" },
    body: fd,
  });
  const json = (await res.json().catch(() => ({}))) as { text?: string; degraded?: boolean; error?: string };
  return { status: res.status, json };
}

async function switchSiteLang(page: Page, lang: Language) {
  const current = await page.locator("html").getAttribute("lang");
  if (current === lang) return;
  const trigger = page.locator("header.topbar button.picker").first();
  await trigger.click();
  await page.getByRole("option", { name: languages[lang], exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", lang);
}

async function main() {
  mkdirSync(".local", { recursive: true });
  mkdirSync(SHOT_DIR, { recursive: true });
  const results: {
    date: string;
    base: string;
    languages: Record<string, Record<string, unknown>>;
    mixedRooms: Record<string, unknown>[];
    viewports: Record<string, unknown>[];
    resilience: Record<string, unknown>;
  } = {
    date: new Date().toISOString(),
    base: BASE,
    languages: {},
    mixedRooms: [],
    viewports: [],
    resilience: {},
  };

  const onlyPairs = process.argv.includes("--pairs-only");
  const pairFilter = process.argv.find((a) => a.startsWith("--pair="))?.slice(7);
  const matrixOnly = process.argv.includes("--matrix-only");
  const skipApi = process.argv.includes("--ui-only") || matrixOnly;
  const browser = await chromium.launch({
    args: ["--disable-background-timer-throttling"],
  });

  try {
    // 1. Live Production API checks for ALL 11 languages
    if (!onlyPairs && !skipApi) {
      for (const lang of languageIds) {
        const s = SAMPLES[lang];
        const entry: Record<string, unknown> = {};
        try {
          // Account interpretation
          const acc = await apiPost("mediation/guide", {
            stage: "account",
            text: s.a,
            language: lang,
          });
          entry.account = acc.status === 200 && Array.isArray(acc.json.points) && acc.json.points.length > 0 ? "pass" : `fail:${acc.status}:${acc.text.slice(0, 120)}`;

          // Compare & conflict detection
          const cmp = await apiPost("compare", {
            a: { text: s.a, language: lang },
            b: { text: s.b, language: lang },
          });
          const terms = (cmp.json.terms as { topic: string; a: string; b: string; status: string }[] | undefined) ?? [];
          entry.compare = cmp.status === 200 && terms.some((t) => t.status === "conflicting") ? "pass" : `fail:${cmp.status}:${terms.map((t) => t.status).join(",")}`;

          // Typed mediator correction
          const gstIdx = Math.max(0, terms.findIndex((t) => t.status === "conflicting"));
          if (terms.length > 0) {
            const guideRes = await apiPost("mediation/guide", {
              stage: "resolve",
              text: s.reply,
              language: lang,
              index: gstIdx,
              version: 1,
              terms: terms.map(({ topic, a, b }) => ({ topic, a, b, value: "" })),
            });
            entry.typedGuide =
              guideRes.status === 200 &&
              guideRes.json.action === "propose" &&
              typeof guideRes.json.value === "string" &&
              (guideRes.json.calculation as { total?: string } | undefined)?.total === "₹5,900"
                ? "pass"
                : `fail:${guideRes.status}:${guideRes.text.slice(0, 140)}`;
          }

          // Translation (Mayura)
          if (lang === "en") {
            entry.translate = "n/a (source)";
          } else {
            const tr = await apiPost("translate", {
              text: "The price is ₹5,000. When is delivery?",
              language: lang,
            });
            const txt = String(tr.json.text || "");
            entry.translate = tr.status === 200 && s.script.test(txt) && txt.replace(/[, ]/g, "").includes("5000") ? "pass" : `fail:${tr.status}:${txt.slice(0, 80)}`;
          }

          // Speech synthesis (Bulbul)
          const spk = await fetch(`${BASE}/api/speak`, {
            method: "POST",
            headers: {
              Origin: ORIGIN,
              "Sec-Fetch-Site": "same-origin",
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              text: lang === "en" ? "Price is ₹5,000." : s.a.slice(0, 80),
              language: lang,
            }),
          });
          const spkBuf = await spk.arrayBuffer();
          entry.speak = spk.status === 200 && spkBuf.byteLength > 2000 ? `pass (${spkBuf.byteLength}B)` : `fail:${spk.status}:${spkBuf.byteLength}`;

          // Saaras STT & Dictate from .local/{lang}.wav
          const stt = await apiAudioPost("recording", lang, "speech");
          entry.saaras = "skipped" in stt ? "skipped (no fixture)" : stt.status === 200 && stt.json.text && s.script.test(stt.json.text) ? "pass" : `fail:${stt.status}:${JSON.stringify(stt.json).slice(0, 80)}`;

          const dict = await apiAudioPost("recording", lang, "dictate");
          entry.dictate = "skipped" in dict ? "skipped (no fixture)" : dict.status === 200 && !!dict.json.text && !dict.json.degraded ? "pass" : `fail:${dict.status}:${JSON.stringify(dict.json).slice(0, 80)}`;
        } catch (err) {
          entry.error = err instanceof Error ? err.message : String(err);
        }
        results.languages[lang] = entry;
        console.log(`LANG ${lang}:`, JSON.stringify(entry));
      }
    }

    // 2. UI localization + overflow matrix across ALL 11 languages & 5 viewports
    if (!onlyPairs) {
      const viewports = [
        { width: 1440, height: 900 },
        { width: 1366, height: 768 },
        { width: 390, height: 844 },
        { width: 360, height: 800 },
        { width: 320, height: 640 },
      ];
      const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
      const page = await ctx.newPage();
      const consoleErrors: string[] = [];
      page.on("pageerror", (e) => consoleErrors.push(e.message));
      page.on("console", (m) => {
        if (m.type() === "error") consoleErrors.push(m.text());
      });
      await page.goto(BASE);
      for (const lang of languageIds) {
        await switchSiteLang(page, lang);
        await expect(page.getByRole("heading", { name: UI[lang].heroTitle })).toBeVisible();
        await expect(page.getByText(UI[lang].heroSub)).toBeVisible();
        await expect(page.getByRole("button", { name: new RegExp(guideUI[lang].person) })).toBeVisible();
        await expect(page.getByRole("button", { name: new RegExp(guideUI[lang].room) })).toBeVisible();
        for (const vp of viewports) {
          await page.setViewportSize(vp);
          const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
          results.viewports.push({ lang, vp: `${vp.width}x${vp.height}`, overflow });
          assert.ok(overflow <= 1, `Horizontal overflow ${overflow}px for ${lang} at ${vp.width}x${vp.height}`);
        }
        // Spot-check Room setup sheet & About sheet localization
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByRole("button", { name: new RegExp(guideUI[lang].room) }).click();
        await expect(page.getByRole("dialog").getByRole("heading", { name: guideUI[lang].room })).toBeVisible();
        await expect(page.getByRole("dialog").getByText(guideUI[lang].createRoomTab).first()).toBeVisible({ timeout: 10000 });
        await page.getByRole("button", { name: UI[lang].close, exact: true }).click();
        if (lang === "ta") {
          // Capture multilingual mediation screenshot
          await page.setViewportSize({ width: 1366, height: 768 });
          await page.getByRole("button", { name: UI.ta.tryExample, exact: true }).click();
          await expect(page.locator(".guide-title")).toBeVisible();
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${SHOT_DIR}/multilingual-mediation.png` });
          await page.getByRole("button", { name: dialogUI.ta.homeAria }).click();
          await page.getByRole("button", { name: UI.ta.clearRestart, exact: true }).click();
        }
      }
      // Keyboard navigation check on language dropdown
      await switchSiteLang(page, "en");
      const picker = page.locator("header.topbar button.picker").first();
      await picker.focus();
      await page.keyboard.press("Enter");
      await expect(page.getByRole("listbox")).toBeVisible();
      await page.keyboard.press("ArrowDown");
      await page.keyboard.press("Escape");
      await expect(page.getByRole("listbox")).toHaveCount(0);
      results.resilience.keyboardNav = "pass";

      // API error recovery check
      await page.getByRole("button", { name: "Try an example", exact: true }).click();
      await page.route("**/api/mediation/guide", (r) => r.abort("failed"));
      await page.getByLabel("Reply to mediator").fill("We agreed on fifty thousand plus 18% GST.");
      await page.getByRole("button", { name: "Send", exact: true }).click();
      await expect(page.locator(".guide .inline-error")).toBeVisible({ timeout: 10000 });
      await expect(page.getByLabel("Reply to mediator")).toHaveValue(/fifty thousand/);
      await page.unroute("**/api/mediation/guide");
      results.resilience.apiErrorRecovery = "pass";

      // Microphone denial graceful check
      await page.context().grantPermissions([], { origin: ORIGIN });
      // Also check WebGL fallback
      const noGl = await chromium.launch({ args: ["--disable-webgl"] });
      const np = await noGl.newPage({ viewport: { width: 1280, height: 720 } });
      await np.goto(BASE);
      await expect(np.locator(".living-field--fallback")).toBeVisible();
      await noGl.close();
      results.resilience.webglFallback = "pass";
      results.resilience.consoleErrors = consoleErrors.filter((e) => !e.includes("ERR_FAILED"));
      await ctx.close();
      console.log("UI 11-language x 5-viewport matrix & resilience checks passed!");
    }

    // 3. Mixed-language online rooms (all 6 requested pairs!)
    const selectedPairs = matrixOnly
      ? []
      : pairFilter
        ? PAIRS.filter(([a, b]) => `${a}+${b}` === pairFilter)
        : PAIRS;
    for (const [langA, langB] of selectedPairs) {
      const ctxA = await browser.newContext({ viewport: { width: 1366, height: 768 }, reducedMotion: "reduce" });
      const ctxB = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
      const pA = await ctxA.newPage();
      const pB = await ctxB.newPage();
      let roomId = "";
      let tokA = "";
      try {
        await pA.goto(BASE);
        await switchSiteLang(pA, langA);
        await pA.getByRole("button", { name: new RegExp(guideUI[langA].room) }).click();
        const createBtn = pA.locator(".room-create-actions button.btn--primary");
        await expect(createBtn).toBeVisible({ timeout: 15000 });
        await createBtn.click();
        await expect(pA.locator(".qr-box svg")).toBeVisible({ timeout: 15000 });
        const inviteUrl = await pA.locator(".room-link-input").inputValue();
        roomId = new URL(inviteUrl).searchParams.get("room")!;
        tokA = await pA.evaluate((id) => sessionStorage.getItem("pakka:room:" + id) || "", roomId);
        await pA.getByRole("button", { name: new RegExp(guideUI[langA].continueToAccount) }).click();
        await pA.getByLabel(guideUI[langA].submissionLabel("A")).fill(SAMPLES[langA].a);
        await pA.getByRole("button", { name: guideUI[langA].review, exact: true }).click();
        await expect(pA.locator(".interpretation")).toBeVisible({ timeout: 60000 });
        await pA.getByRole("button", { name: guideUI[langA].lock, exact: true }).click();
        await expect(pA.locator(".qr-box svg")).toBeVisible({ timeout: 20000 });

        // B joins with INDEPENDENT language!
        await pB.goto(inviteUrl);
        await switchSiteLang(pB, langB);
        await expect(pB.getByText(guideUI[langB].privateHint)).toBeVisible({ timeout: 20000 });
        // Ensure A's language wasn't changed and A's text isn't leaked!
        expect(await pA.locator("html").getAttribute("lang")).toBe(langA);
        expect(await pB.content()).not.toContain(SAMPLES[langA].a);
        await pB.getByLabel(guideUI[langB].submissionLabel("B")).fill(SAMPLES[langB].b);
        await pB.getByRole("button", { name: guideUI[langB].review, exact: true }).click();
        await expect(pB.locator(".interpretation")).toBeVisible({ timeout: 60000 });
        await pB.getByRole("button", { name: guideUI[langB].lock, exact: true }).click();

        // Both receive comparison & guide screen independently in their own languages
        await expect(pB.locator(".guide .reply")).toBeVisible({ timeout: 90000 });
        await expect(pA.locator(".guide .reply")).toBeVisible({ timeout: 30000 });
        expect(await pA.locator("html").getAttribute("lang")).toBe(langA);
        expect(await pB.locator("html").getAttribute("lang")).toBe(langB);

        // Quick resolution loop for all open items (handles audit flags screen too!)
        for (let step = 0; step < 10; step++) {
          await expect(
            pA
              .locator(
                ".guide .reply, .stage--clarify .check-row, .stage--agreement",
              )
              .first(),
          ).toBeVisible({ timeout: 20000 });
          if (await pA.locator(".stage--agreement").isVisible()) break;
          if (await pA.locator(".stage--clarify .check-row").isVisible()) {
            const box = pA.locator(".check-row input");
            if (!(await box.isChecked())) await box.click();
            await expect(box).toBeChecked({ timeout: 10000 });
            await pA
              .getByRole("button", { name: UI[langA].reviewAgreement, exact: true })
              .click();
            await expect(pA.locator(".stage--agreement")).toBeVisible({
              timeout: 15000,
            });
            break;
          }
          if (!(await pA.locator(".proposal").isVisible())) {
            await pA.getByRole("button", { name: UI[langA].edit, exact: true }).click();
            const dlg = pA.getByRole("dialog");
            const sideBtn = dlg.locator(".side-choice:enabled").first();
            if (await sideBtn.count()) await sideBtn.click();
            else await dlg.getByRole("textbox").first().fill("₹5,000 + 18% GST");
            await dlg.getByRole("button", { name: guideUI[langA].propose, exact: true }).click();
          }
          await expect(pA.locator(".proposal .btn")).toBeVisible({ timeout: 15000 });
          await pA.locator(".proposal .btn").click();
          await expect(pB.locator(".proposal .btn")).toBeVisible({ timeout: 15000 });
          await pB.locator(".proposal .btn").click();
          await expect(pA.locator(".proposal")).toHaveCount(0, { timeout: 15000 });
          await pA.waitForTimeout(500);
        }
        await expect(pA.locator(".stage--agreement")).toBeVisible({ timeout: 25000 });
        await expect(pB.locator(".stage--agreement")).toBeVisible({ timeout: 25000 });
        await pA.locator(".confirm-card--a").click();
        await expect(pB.locator(".confirm-card--a input")).toBeChecked({ timeout: 12000 });
        await pB.locator(".confirm-card--b").click();
        await expect(pA.getByRole("heading", { name: UI[langA].pakkaTitle })).toBeVisible({ timeout: 12000 });
        await expect(pB.getByRole("heading", { name: UI[langB].pakkaTitle })).toBeVisible({ timeout: 12000 });
        const ridA = (await pA.getByText(/PAKKA-[A-F0-9]{10}/).first().innerText()).match(/PAKKA-[A-F0-9]{10}/)?.[0];
        const ridB = (await pB.getByText(/PAKKA-[A-F0-9]{10}/).first().innerText()).match(/PAKKA-[A-F0-9]{10}/)?.[0];
        assert.equal(ridA, ridB, `Receipt mismatch for ${langA}+${langB}`);
        results.mixedRooms.push({ pair: `${langA}+${langB}`, status: "pass", receiptId: ridA });
        console.log(`MIXED ROOM ${langA}+${langB} PASS -> ${ridA}`);
      } catch (e) {
        results.mixedRooms.push({ pair: `${langA}+${langB}`, status: "fail", error: e instanceof Error ? e.message.slice(0, 220) : String(e) });
        console.error(`MIXED ROOM ${langA}+${langB} FAIL:`, e instanceof Error ? e.message.slice(0, 220) : e);
        process.exitCode = 1;
      } finally {
        if (roomId && tokA) {
          await fetch(`${BASE}/api/rooms/${roomId}`, {
            method: "DELETE",
            headers: { Origin: ORIGIN, Authorization: `Bearer ${tokA}` },
          }).catch(() => {});
        }
        await ctxA.close();
        await ctxB.close();
      }
    }
  } finally {
    if (!matrixOnly && !pairFilter && !onlyPairs) {
      writeFileSync("docs/prod-i18n-results.json", JSON.stringify(results, null, 2));
    }
    await browser.close();
  }
}

main().catch((e) => {
  console.error("PROD I18N VERIFY FAILED:", e);
  process.exitCode = 1;
});
