import { chromium, expect } from "@playwright/test";
import { mkdirSync } from "node:fs";

async function main() {
  const url = process.argv[2] || "http://localhost:3000";
  mkdirSync(".local", { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1365, height: 850 },
    });
    page.on("response", (response) => {
      if (response.url().includes("/api/"))
        console.log(new URL(response.url()).pathname, response.status());
    });
    page.on("pageerror", (e) => console.error(e.message.slice(0, 90)));
    await page.goto(url);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await expect(button("Try an example")).toBeVisible();
    await page.screenshot({ path: ".local/desktop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: ".local/mobile.png", fullPage: true });
    expect(
      await page.evaluate(() => document.body.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await button("Try an example").click();
    await page.getByRole("button", { name: "Participant B language" }).click();
    await page.getByRole("option", { name: "हिन्दी" }).click();
    await button("Continue to comparison").click();
    await expect(button("Resolve differences")).toBeVisible({ timeout: 100000 });
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.screenshot({ path: ".local/review.png", fullPage: true });
    await button("Listen").click();
    await button("Listen").last().click();
    await expect(page.locator("audio").first()).toHaveJSProperty(
      "readyState",
      4,
      { timeout: 55000 },
    );
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await button("Resolve differences").click();
    for (let step = 0; step < 16; step++) {
      if (
        await page
          .getByRole("heading", { name: "Confirm together" })
          .isVisible()
          .catch(() => false)
      )
        break;
      const box = page.getByRole("textbox", { name: /Agreed/ });
      if (await box.isVisible().catch(() => false)) {
        if (!(await box.inputValue()))
          await box.fill("INR 5000 including delivery");
      }
      const check = page.getByRole("checkbox");
      if (await check.isVisible().catch(() => false)) await check.check();
      const nextBtn = page.getByRole("button", {
        name: /^(Save & next|Review agreement)$/,
      });
      if (!(await nextBtn.isVisible().catch(() => false))) break;
      await nextBtn.click();
      await page.waitForTimeout(350);
    }
    await expect(
      page.getByRole("heading", { name: "Confirm together" }),
    ).toBeVisible({ timeout: 15000 });
    await expect(page.locator("p[lang=hi]")).toContainText(/[\u0900-\u097f]/, {
      timeout: 35000,
    });
    for (const check of await page.getByRole("checkbox").all())
      await check.check();
    await expect(page.getByRole("heading", { name: "Pakka!" })).toBeVisible();
    await expect(button("Print or save PDF")).toBeVisible();
    await page.screenshot({ path: ".local/confirmed.png", fullPage: true });
    await button("Edit terms").click();
    await button("Review & confirm").click();
    await expect(button("Print or save PDF")).toHaveCount(0);
    console.log("Browser flow passed");
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 750));
  process.exitCode = 1;
});
