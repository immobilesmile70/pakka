import { expect, type Page } from "@playwright/test";

export async function classicExample(page: Page) {
  await page.getByRole("button", { name: /In person/ }).click();
  await page
    .getByLabel("Participant A submission")
    .fill(
      "I’ll deliver 20 wooden chairs on Friday for ₹5,000. Delivery is included.",
    );
  await page.getByRole("button", { name: "Next: Participant B" }).click();
  await page
    .getByLabel("Participant B submission")
    .fill(
      "I’m buying 20 wooden chairs for ₹6,000. They should arrive on Friday.",
    );
  await page.getByRole("button", { name: "Review both sides" }).click();
}

export async function resolveTogether(page: Page, remote?: Page) {
  for (let step = 0; step < 17; step++) {
    const screen = page
      .locator(".guide .reply, .stage--clarify .check-row, .stage--agreement")
      .first();
    await expect(screen).toBeVisible({ timeout: 20000 });
    if (await page.locator(".stage--agreement").isVisible()) return;
    if (await page.locator(".stage--clarify .check-row").isVisible()) {
      await page.locator(".check-row input").click();
      await expect(page.locator(".check-row input")).toBeChecked({
        timeout: 8000,
      });
      await page.getByRole("button", { name: "Review agreement" }).click();
      if (remote) {
        const other = remote.getByRole("button", { name: "Review agreement" });
        if (await other.isVisible()) await other.click();
      }
      await expect(page.locator(".stage--agreement")).toBeVisible();
      return;
    }

    if (!(await page.locator(".proposal").isVisible())) {
      await page.getByRole("button", { name: "Edit", exact: true }).click();
      const form = page.getByRole("dialog");
      const side = form.locator(".side-choice:enabled").first();
      if (await side.count()) await side.click();
      else
        await form
          .getByRole("textbox", { name: /Agreed/ })
          .fill("INR 5000 including delivery");
      await form.getByRole("button", { name: "Propose wording" }).click();
    }
    const value = await page.locator(".proposal strong").innerText();
    const approve = page.locator(".proposal .btn");
    if (remote) await expect(approve).toContainText("Participant A");
    const first = await approve.innerText();
    await approve.click();
    const second = remote ?? page;
    if (remote) {
      await expect(page.locator(".guide-title")).toContainText(
        "Waiting for Participant B",
      );
      await expect(remote.locator(".proposal strong")).toHaveText(value, {
        timeout: 10000,
      });
    }
    await expect(second.locator(".proposal .btn")).toContainText(
      first.includes("Participant A") ? "Participant B" : "Participant A",
    );
    await second.locator(".proposal .btn").click();
    await expect(page.locator(".proposal")).toHaveCount(0, { timeout: 12000 });

    await page.waitForTimeout(600);
  }
  throw new Error("Mediation did not advance to review");
}
