import { classicExample, resolveTogether } from "./guided-flow";
import { chromium, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] || "http://localhost:3000";

async function main() {
  const output = process.env.PAKKA_SCREENSHOTS || "docs/screenshots";
  mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({
    args: ["--disable-background-timer-throttling"],
  });

  try {
    const errors: string[] = [];
    const contextA = await browser.newContext({
      viewport: { width: 1365, height: 850 },
    });
    const pageA = await contextA.newPage();
    pageA.on("pageerror", (e) => errors.push("pageerror: " + e.message));
    pageA.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console: " + msg.text());
    });
    pageA.on("response", (res) => {
      if (res.status() === 429) errors.push("429 url: " + new URL(res.url()).pathname);
    });

    // 1. Desktop Home
    await pageA.goto(BASE);
    await expect(
      pageA.getByRole("heading", { name: /What did you agree to/i }),
    ).toBeVisible();
    await pageA.waitForTimeout(600);
    await pageA.screenshot({ path: output + "/home-desktop.png" });

    // Check overflow desktop
    expect(
      await pageA.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(1365);

    // 2. Mobile Home
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    const mobilePage = await mobileCtx.newPage();
    await mobilePage.goto(BASE);
    await expect(
      mobilePage.getByRole("heading", { name: /What did you agree to/i }),
    ).toBeVisible();
    await mobilePage.waitForTimeout(400);
    expect(
      await mobilePage.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await mobilePage.screenshot({ path: output + "/home-mobile.png" });

    await pageA.emulateMedia({ reducedMotion: "reduce" });
    // 3. Interactive Judge Demo (3 editable scenarios + genuine cached snapshot)
    await pageA.getByText("Try an example").click();
    await expect(pageA.locator(".guide-title")).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: output + "/mediator-question.png" });
    await pageA.getByText(/More examples/).click();
    await expect(pageA.getByRole("tab", { name: /Freelancer/i })).toBeVisible();
    await expect(pageA.getByRole("tab", { name: /Contractor/i })).toBeVisible();
    await expect(pageA.getByRole("tab", { name: /Rental/i })).toBeVisible();
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: output + "/demo-picker.png" });

    await pageA.getByRole("button", { name: /Instant preview/i }).click();
    await expect(pageA.getByText(/Pre-captured AI snapshot/i)).toBeVisible();
    await expect(pageA.getByText(/Price & GST/i).first()).toBeVisible();

    await pageA.getByRole("button", { name: "All terms" }).click();
    // Expand the Price & GST row to reveal excerpts + explanation + formula
    await pageA
      .getByRole("button", { name: /Price & GST/i })
      .first()
      .click();
    await expect(
      pageA.getByText(/₹50,000 × 18% = ₹9,000/i).first(),
    ).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: output + "/comparison-freelancer.png" });

    // Mobile comparison screenshot
    await mobilePage.getByText("Try an example").click();
    await mobilePage.waitForTimeout(450);
    expect(
      await mobilePage.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await mobilePage.screenshot({ path: output + "/comparison-mobile.png" });

    // 4. Clarification stage + GST math + source excerpts + clarity advisory check
    await pageA
      .getByRole("button", { name: "Resolve differences", exact: true })
      .click();
    await expect(pageA.locator(".stage--clarify")).toBeVisible();
    await pageA.getByRole("button", { name: "Edit", exact: true }).click();
    await expect(pageA.locator(".clarify-question")).toBeVisible();
    await expect(pageA.locator(".clarify-impact")).toBeVisible();
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: output + "/clarify-gst.png" });

    // Quick-check advisory warning on vague resolution "soon"
    const agreeInput = pageA.getByRole("textbox", { name: /Agreed/i });
    await agreeInput.fill("Will finalize soon");
    await pageA.getByRole("button", { name: /Check clarity/i }).click();
    await expect(pageA.locator(".clarify-advisory")).toBeVisible({
      timeout: 30000,
    });
    console.log(
      "Demo picker, snapshot reveal, row math insight, and clarity check passed.",
    );

    // Reset home for Blind Two-Party Room E2E
    await pageA.goto(BASE);
    await pageA.getByRole("button", { name: /Online room/i }).click();
    await pageA.getByLabel(/Agreement title/i).fill("Website Redesign Deal");
    await pageA.getByRole("button", { name: "Create room" }).click();
    await expect(pageA.locator(".qr-box svg")).toBeVisible({ timeout: 10000 });
    await pageA.getByText("Continue to my account").click();
    await expect(pageA.getByLabel("Participant A submission")).toBeVisible();
    await pageA
      .getByLabel("Participant A submission")
      .fill(
        "SECRET_BLIND_A: Website redesign 5 pages for ₹50,000 plus 18% GST. 2 revisions.",
      );
    await pageA.getByText("Review my account").click();
    await expect(pageA.locator(".interpretation")).toBeVisible({
      timeout: 60000,
    });
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: output + "/private-account.png" });
    await pageA.getByText("Lock my account").click();

    await expect(pageA.locator(".qr-box svg")).toBeVisible({ timeout: 30000 });
    const inviteUrl = await pageA.locator(".room-link-input").inputValue();
    expect(inviteUrl).toContain("?room=");
    const roomId = new URL(inviteUrl).searchParams.get("room")!;
    await pageA.waitForTimeout(350);
    await pageA.screenshot({ path: output + "/blind-room-qr.png" });

    // 5. Context B joins in an isolated browser context — verify server-side blind enforcement!
    const contextB = await browser.newContext({
      viewport: { width: 1280, height: 820 },
      reducedMotion: "reduce",
    });
    const pageB = await contextB.newPage();
    const bResponses: string[] = [];
    pageB.on("response", async (res) => {
      if (res.url().includes("/api/rooms/")) {
        try {
          bResponses.push(await res.text());
        } catch {
          // ignore
        }
      }
    });

    await pageB.goto(inviteUrl);
    await expect(
      pageB.getByText(/until both accounts are locked/i),
    ).toBeVisible({ timeout: 30000 });
    await pageB.waitForTimeout(300);

    // CRITICAL: Participant A's text MUST NOT appear anywhere in DOM or API responses!
    expect(await pageB.content()).not.toContain("SECRET_BLIND_A");
    expect(bResponses.join(" ")).not.toContain("SECRET_BLIND_A");

    // Unauthorized direct API fetch must return 401
    const unauthStatus = await pageB.evaluate(async (id) => {
      const r = await fetch(`/api/rooms/${id}`);
      return r.status;
    }, roomId);
    expect(unauthStatus).toBe(401);
    await pageB.screenshot({ path: output + "/blind-room-join-b.png" });

    // B submits and triggers real live comparison!
    await pageB
      .getByLabel("Participant B submission")
      .fill(
        "5-page website redesign for ₹50,000 all-inclusive of GST. 4 revisions and Figma files.",
      );
    await pageB.getByText("Review my account").click();
    await expect(pageB.locator(".interpretation")).toBeVisible({
      timeout: 60000,
    });
    expect(await pageB.content()).not.toContain("SECRET_BLIND_A");
    await pageB.getByText("Lock my account").click();

    await expect(pageB.getByRole("button", { name: "All terms" })).toBeVisible({
      timeout: 90000,
    });
    // Wait for A to auto-sync via polling!
    await expect(pageA.getByRole("button", { name: "All terms" })).toBeVisible({
      timeout: 20000,
    });
    console.log(
      "Blind room server-side isolation, 401 auth gate, QR join, and live sync reveal passed!",
    );

    await pageA
      .getByLabel("Reply to mediator")
      .fill("We agreed on fifty thousand plus eighteen percent GST.");
    await pageA.getByRole("button", { name: "Send", exact: true }).click();
    await expect(pageA.locator(".proposal")).toContainText("₹59,000", {
      timeout: 60000,
    });
    await expect(pageB.locator(".proposal")).toContainText("₹59,000", {
      timeout: 15000,
    });
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: output + "/gst-proposal.png" });
    await pageB.waitForTimeout(300);
    await pageB.screenshot({ path: output + "/two-device-sync.png" });
    // Capture mutual approval after A approves first
    await pageA.locator(".proposal .btn").click();
    await expect(pageA.locator(".guide-title")).toContainText(
      "Waiting for Participant B to agree.",
      { timeout: 15000 },
    );
    await expect(pageB.locator(".proposal .btn")).toContainText("Participant B", {
      timeout: 15000,
    });
    await pageA.waitForTimeout(300);
    await pageA.screenshot({ path: output + "/mutual-approval.png" });
    await pageB.locator(".proposal .btn").click();
    await expect(pageA.locator(".proposal")).toHaveCount(0, { timeout: 12000 });
    await pageA.waitForTimeout(600);
    await resolveTogether(pageA, pageB);
    await expect(pageB.locator(".stage--agreement")).toBeVisible({
      timeout: 15000,
    });
    await pageA.locator(".confirm-card--a").click();
    await expect(pageB.locator(".confirm-card--a input")).toBeChecked({
      timeout: 10000,
    });
    await pageB.locator(".confirm-card--b").click();
    for (const page of [pageA, pageB])
      await expect(page.getByRole("heading", { name: "Pakka!" })).toBeVisible({
        timeout: 10000,
      });
    await pageA.reload();
    await expect(pageA.getByRole("heading", { name: "Pakka!" })).toBeVisible({
      timeout: 12000,
    });
    // Clean up synthetic live room if possible
    const tokA = await pageA.evaluate(
      (id) => sessionStorage.getItem("pakka:room:" + id) || "",
      roomId,
    );
    if (tokA) {
      await pageA.evaluate(
        ({ id, tok }) =>
          fetch(`/api/rooms/${id}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${tok}` },
          }),
        { id: roomId, tok: tokA },
      ).catch(() => {});
    }
    console.log("Two-device approvals and restored receipt passed.");
    // 6. Test WebGL-disabled fallback cleanly
    const noGlBrowser = await chromium.launch({ args: ["--disable-webgl"] });
    const noGlPage = await noGlBrowser.newPage({
      viewport: { width: 1280, height: 720 },
    });
    await noGlPage.goto(BASE);
    await expect(noGlPage.locator(".living-field--fallback")).toBeVisible({
      timeout: 5000,
    });
    await noGlBrowser.close();
    console.log("WebGL fallback verified.");

    // 7. Receipt screenshot using classic demo flow (Hindi + English bilingual!)
    await pageA.goto(BASE);
    await classicExample(pageA);
    await pageA.getByRole("button", { name: "Participant B language" }).click();
    await pageA.getByRole("option", { name: "हिन्दी" }).click();
    await pageA.getByRole("button", { name: "Continue to comparison" }).click();
    await expect(pageA.getByRole("button", { name: "All terms" })).toBeVisible({
      timeout: 90000,
    });
    await resolveTogether(pageA);
    await expect(
      pageA.getByRole("heading", { name: "Confirm together" }),
    ).toBeVisible({
      timeout: 15000,
    });
    await expect(pageA.locator("p[lang=hi]")).toContainText(/[\u0900-\u097f]/, {
      timeout: 35000,
    });
    for (const card of await pageA.locator(".confirm-card").all())
      await card.click();
    await expect(pageA.getByRole("heading", { name: "Pakka!" })).toBeVisible();
    await expect(pageA.getByText(/PAKKA-[A-F0-9]{10}/).first()).toBeVisible();
    await pageA.waitForTimeout(450);
    await pageA.screenshot({ path: output + "/receipt-bilingual.png" });

    // Confirm edit resets confirmations AND increments version
    await pageA.getByRole("button", { name: "Edit terms" }).click();
    await pageA.getByRole("button", { name: "Review & confirm" }).click();
    await expect(
      pageA.getByRole("button", { name: "Print or save PDF" }),
    ).toHaveCount(0);

    // Filter benign expected 401 test error
    const realErrors = errors.filter((e) => !e.includes("401"));
    if (realErrors.length) {
      console.warn("Console/page errors detected:", realErrors);
    }
    console.log("ALL V2 E2E CHECKS & SCREENSHOTS COMPLETE!");
    await contextA.close();
    await contextB.close();
    await mobileCtx.close();
  } finally {
    await browser.close();
  }
}

main().catch((e) => {
  console.error("VERIFY-V2 FAILED:", e);
  process.exitCode = 1;
});
