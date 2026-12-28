import { chromium, expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { classicExample, resolveTogether } from "./guided-flow";
import { languageIds, languages } from "../lib/languages";
import { DEMO_SCENARIOS } from "../lib/demo-scenarios";

const url = process.argv[2] || "http://localhost:3000";
const live = process.argv.includes("--live");
const out = ".local/sprint";
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const wait = { timeout: 15000 };

async function layout(page: Page, name: string) {
  const overflow = await page.evaluate(() => {
    const containers = [
      document.documentElement,
      ...document.querySelectorAll(
        ".stage-host, .guide, .guide-composer-region, dialog[open] .sheet-body",
      ),
    ];
    return containers
      .filter((el) => el.scrollWidth > el.clientWidth + 2)
      .map((el) => el.className);
  });
  expect(overflow, name).toEqual([]);
}

async function submittedRoom(a: Page, b: Page) {
  await a.getByRole("button", { name: /Online room/ }).click();
  const label = a.locator("#room-deal-label");
  await label.fill("Synthetic quotation");
  await label.press("Enter");
  const invitation = a.locator(".room-link-input");
  await expect(invitation).toBeVisible(wait);
  const invite = await invitation.inputValue();
  await expect(a.locator(".qr-box svg")).toBeVisible(wait);
  await button(a, "Continue to my account").click();
  const account = async (p: Page, role: string, text: string) => {
    const input = p.getByLabel("Participant " + role + " submission");
    await expect(input).toBeVisible(wait);
    await input.fill(" ");
    await expect(button(p, "Review my account")).toBeDisabled();
    await input.fill(text);
    await button(p, "Review my account").click();
    await expect(p.locator(".interpretation")).toBeVisible({ timeout: 65000 });
    await button(p, "Lock my account").click();
  };
  await account(
    a,
    "A",
    "Print 50 invitations for INR 5000. Delivery on Friday.",
  );
  await expect(a.locator(".stage--room")).toBeVisible(wait);
  const id = new URL(invite).searchParams.get("room")!;
  const seen: string[] = [];
  b.on("response", async (res) => {
    if (res.url().includes("/api/rooms/") && !res.url().endsWith("/submit")) {
      try {
        seen.push(await res.text());
      } catch {
        /* cancelled navigation */
      }
    }
  });
  await b.goto(invite);
  await expect(b.getByLabel("Participant B submission")).toBeVisible(wait);
  expect(
    await b.evaluate(
      async (id) => (await fetch("/api/rooms/" + id)).status,
      id,
    ),
  ).toBe(401);
  expect(await b.locator("body").innerText()).not.toContain("5000");
  const joined = b.waitForResponse((r) => r.url().endsWith("/join"));
  const started = b.waitForRequest((r) => r.url().endsWith("/compare"), {
    timeout: 80000,
  });
  await account(
    b,
    "B",
    "Print 50 invitations for INR 6000. Delivery on Monday.",
  );
  const joinBody = await (await joined).json();
  expect(joinBody.room.submissions.a).toBeNull();
  expect(joinBody.room.comparison).toBeNull();
  expect(seen.join("")).not.toContain("INR 5000");
  await started;
  await a.reload();
  await expect(a.locator(".guide .reply")).toBeVisible({ timeout: 120000 });
  await expect(b.locator(".guide .reply")).toBeVisible(wait);
  console.log(
    "PASS shared link, two live previews, independent locks, isolation, reload during analysis",
  );
  await expect(a.locator(".option-card:enabled").first()).toBeVisible(wait);
  const issue = await a.locator(".option-card").allInnerTexts();
  const price = /5,?000|6,?000/.test(issue.join(" "));
  const reply = a.getByLabel("Reply to mediator");
  await reply.fill(
    price
      ? "Set the price at INR 5500."
      : "Deliver the invitations on Tuesday.",
  );
  await reply.press("Enter");
  await expect(
    a.locator("[data-mediation-state=awaiting_local_confirmation]"),
  ).toContainText(price ? /5,?500/ : /Tuesday/i, { timeout: 65000 });
  await expect(b.locator(".is-incoming-screen")).toHaveCount(0);
  await button(a, "Send to Participant B").click();
  await expect(b.locator(".is-incoming-screen")).toBeVisible(wait);
  await b.reload();
  await expect(b.locator(".is-incoming-screen")).toBeVisible(wait);
  await button(b, "Accept").click();
  await expect(a.locator(".is-waiting-screen")).toHaveCount(0, wait);
  console.log(
    "PASS live typed proposal, private preview, send and explicit acceptance after recipient refresh",
  );
  await resolveTogether(a, b).catch(async (error) => {
    for (const [name, page] of [
      ["a", a],
      ["b", b],
    ] as const) {
      await page
        .locator("main")
        .screenshot({ path: out + "/last-stage-" + name + ".png" })
        .catch(() => {});
    }
    throw error;
  });
  await expect(b.locator(".stage--agreement")).toBeVisible(wait);
  await a.locator(".confirm-card--a").click();
  await expect(b.locator(".confirm-card--a input")).toBeChecked(wait);
  await expect(a.locator(".confirm-card--b input")).toBeDisabled();
  const first = await a.evaluate(async (id) => {
    const endpoint = "/api/rooms/" + id;
    const headers = {
      Authorization: "Bearer " + sessionStorage.getItem("pakka:room:" + id),
      "Content-Type": "application/json",
    };
    const room = await (await fetch(endpoint, { headers })).json();
    const repeat = await (
      await fetch(endpoint + "/confirm", {
        method: "POST",
        headers,
        body: JSON.stringify({ agreed: true, version: room.version }),
      })
    ).json();
    const stale = await fetch(endpoint + "/confirm", {
      method: "POST",
      headers,
      body: JSON.stringify({ agreed: true, version: room.version - 1 }),
    });
    return [
      !!room.confirmations.a && room.confirmations.a === repeat.confirmations.a,
      stale.status,
    ];
  }, id);
  expect(first).toEqual([true, 409]);
  await b.locator(".confirm-card--b").click();
  for (const p of [a, b])
    await expect(button(p, "Print or save PDF")).toBeEnabled(wait);
  expect(await a.locator(".agreement-meta-pills").innerText()).toEqual(
    await b.locator(".agreement-meta-pills").innerText(),
  );
  const pdf = await a.pdf({ format: "A4", path: out + "/room.pdf" });
  expect(pdf.length).toBeGreaterThan(8000);
  await b.close();
  await a.reload();
  await expect(button(a, "Print or save PDF")).toBeEnabled(wait);
  const removed = await a.evaluate(
    async (id) =>
      (
        await fetch("/api/rooms/" + id, {
          method: "DELETE",
          headers: {
            Authorization:
              "Bearer " + sessionStorage.getItem("pakka:room:" + id),
          },
        })
      ).status,
    id,
  );
  expect(removed).toBe(200);
  await expect(a.locator("main [role=alert]")).toContainText(
    /expired|deleted/,
    wait,
  );
  console.log(
    "PASS acceptance after refresh, next issue, duplicate & stale confirmation, equal IDs, PDF, room removal",
  );
}

async function offline(page: Page) {
  await page.route("**/api/**", (route) =>
    route.fulfill({
      status: 503,
      json: { error: "Service unavailable. Try again." },
    }),
  );
  const sizes = [
    [1440, 900],
    [1280, 720],
    [390, 844],
    [320, 640],
  ];
  for (const id of languageIds) {
    const picker = page.locator(".topbar .picker");
    await picker.click();
    await page
      .getByRole("option", { name: languages[id], exact: true })
      .click();
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await layout(page, id + " " + width);
    }
  }
  console.log("PASS 44 landing language/viewport combinations");
  await page.reload();
  await page.waitForTimeout(500);
  await page.getByRole("button", { name: /Online room/ }).click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  expect(
    await page.evaluate(() => !!document.activeElement?.closest("dialog")),
  ).toBe(true);
  await page.keyboard.press("Escape");
  await expect(page.locator(".mode-choice").last()).toBeFocused();
  await button(page, "Try an example").click();
  await expect(page.locator(".option-card").first()).toBeVisible();
  await layout(page, "small demo");
  await button(page, "Record").click();
  await expect(page.locator(".guide .inline-error")).toBeVisible();
  await page.setViewportSize({ width: 390, height: 470 });
  const reply = page.getByLabel("Reply to mediator");
  await reply.fill("INR 52000 including GST");
  await reply.press("Enter");
  await expect(page.locator(".guide .inline-error")).toContainText(
    "Service unavailable",
  );
  await page.locator(".guide .inline-error button").click();
  await expect(page.locator(".proposal")).toContainText("52000");
  await layout(page, "short viewport");
  await button(page, "Dismiss proposal").click();
  console.log(
    "PASS modal focus and Escape, mic denial, unavailable guide, direct text recovery",
  );
  await page.setViewportSize({ width: 1280, height: 720 });
  await resolveTogether(page);
  await page.locator(".confirm-card--a").click();
  await page.waitForTimeout(1250);
  await expect(page.locator(".confirm-card--b input")).not.toBeChecked();
  await expect(button(page, "Print or save PDF")).toHaveCount(0);
  await page.locator(".confirm-card--b").click();
  await expect(button(page, "Print or save PDF")).toBeEnabled();
  const excerpts = page.getByLabel("Include original excerpts in PDF");
  await expect(excerpts).not.toBeChecked();
  await page.pdf({ format: "A4", path: out + "/demo-terms.pdf" });
  await excerpts.check();
  await page.pdf({ format: "A4", path: out + "/demo-excerpts.pdf" });
  await button(page, "Edit terms").click();
  await button(page, "Review & confirm").click();
  await expect(page.locator(".confirm-card input:checked")).toHaveCount(0);
  console.log(
    "PASS complete stored demo, separate final checks and edit reset",
  );
  await page.reload();
  await button(page, "Try an example").click();
  await expect(page.locator(".guide .reply")).toBeVisible();
  await page.reload();
  await classicExample(page);
  // Simulate a fully matching comparison only to exercise the zero-issue UI branch.
  const sample = DEMO_SCENARIOS[0].snapshot!;
  await page.route("**/api/compare", (route) =>
    route.fulfill({
      json: {
        ...sample,
        flags: [],
        terms: [
          {
            ...sample.terms[0],
            a: "20 chairs",
            b: "20 chairs",
            status: "aligned",
            confidence: 1,
          },
        ],
      },
    }),
  );
  await button(page, "Continue to comparison").click();
  await expect(page.locator(".stage--agreement")).toBeVisible();
  await expect(page.locator(".confirm-card input:checked")).toHaveCount(0);
  console.log(
    "PASS fresh replay and zero-issue UI branch (synthetic response)",
  );
}

async function interruptVoice(page: Page) {
  await page.context().grantPermissions(["microphone"]);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      if (!Reflect.get(window, "allowTestMic"))
        throw new DOMException("Permission denied", "NotAllowedError");
      const stream = new AudioContext().createMediaStreamDestination().stream;
      const tracks = stream.getAudioTracks();
      Reflect.set(window, "testMic", tracks);
      return stream;
    };
  });
  await page.route("**/api/voice/**", (route) =>
    route.fulfill({
      json: { url: "wss://voice.invalid/test", reference_id: "synthetic" },
    }),
  );
  let disconnect!: () => Promise<void>;
  await page.routeWebSocket("wss://voice.invalid/**", (ws) => {
    ws.onMessage(() => {});
    disconnect = () =>
      ws.close({ code: 1011, reason: "Synthetic interruption" });
  });
  await page.goto(url);
  await button(page, "Try an example").click();
  await button(page, "Talk to Mediator").click();
  if (await button(page, "Start call").isDisabled()) {
    console.log("SKIP interrupted socket, voice not configured");
    return;
  }
  await button(page, "Start call").click();
  await expect(page.locator(".med-recovery")).toContainText(
    "Microphone access was blocked",
    wait,
  );
  await page.evaluate(() => Reflect.set(window, "allowTestMic", true));
  await page.locator(".mediator-panel .btn").last().click();
  await expect(page.locator(".mediator-panel")).toContainText("Mic live", wait);
  const mic = () =>
    page.evaluate(() =>
      (Reflect.get(window, "testMic") as MediaStreamTrack[] | undefined)?.map(
        (t) => t.readyState,
      ),
    );
  await expect.poll(mic).toEqual(["live"]);
  await disconnect();
  await expect(page.locator(".med-recovery")).toContainText(
    "disconnected",
    wait,
  );
  await expect.poll(mic).toEqual(["ended"]);
  await page.locator(".med-recovery button").click();
  await expect(page.getByLabel("Reply to mediator")).toBeEditable();
  await expect(page.locator(".proposal")).toHaveCount(0);
  console.log(
    "PASS synthetic socket disconnection stops microphone and restores text without a proposal",
  );
}

async function main() {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url))
    throw new Error("Use a local test server.");
  mkdirSync(out, { recursive: true });
  const browser = await chromium.launch({
    args: [
      "--disable-webgl",
      "--disable-background-timer-throttling",
      "--use-fake-device-for-media-stream",
    ],
  });
  try {
    const a = await browser.newPage({
      permissions: [],
      viewport: { width: 1280, height: 720 },
      reducedMotion: "reduce",
    });
    const b = await browser.newPage({
      permissions: [],
      viewport: { width: 390, height: 844 },
    });
    const errors: string[] = [];
    for (const p of [a, b]) p.on("pageerror", (e) => errors.push(e.name));
    await a.goto(url);
    if (live) await submittedRoom(a, b);
    else {
      await interruptVoice(b);
      await offline(a);
    }
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(String(e).slice(0, 550));
  process.exitCode = 1;
});
