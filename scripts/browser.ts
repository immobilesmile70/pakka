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
    await page.getByLabel("Participant B language").selectOption("hi");
    await button("Compare versions").click();
    await expect(
      page.getByRole("heading", { name: "Review the terms" }),
    ).toBeVisible({ timeout: 100000 });
    await page.setViewportSize({ width: 1280, height: 850 });
    await page.screenshot({ path: ".local/review.png", fullPage: true });
    await button("Listen").first().click();
    await expect(page.locator("audio").first()).toHaveJSProperty(
      "readyState",
      4,
      { timeout: 55000 },
    );
    for (const field of await page
      .getByRole("textbox", { name: /Agreed/ })
      .all()) {
      if (!(await field.inputValue()))
        await field.fill("INR 5000 including delivery");
    }
    for (const check of await page.getByRole("checkbox").all())
      await check.check();
    await button("Review summary").click();
    await expect(page.locator("p[lang=hi]")).toContainText(/[\u0900-\u097f]/, {
      timeout: 35000,
    });
    for (const check of await page.getByRole("checkbox").all())
      await check.check();
    await expect(button("Print or save PDF")).toBeVisible();
    await page.screenshot({ path: ".local/confirmed.png", fullPage: true });
    await button("Edit terms and reset confirmations").click();
    await button("Review summary").click();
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
