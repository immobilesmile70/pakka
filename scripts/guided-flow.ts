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
  for (let step = 0; step < 20; step++) {
    const screen = page
      .locator(
        ".guide .reply, .guide.is-waiting-screen, .guide.is-incoming-screen, .guide.is-resolved-screen, .stage--clarify .check-row, .stage--agreement",
      )
      .first();
    await expect(screen).toBeVisible({ timeout: 20000 });
    if (await page.locator(".stage--agreement").isVisible()) return;
    if (await page.locator(".guide.is-resolved-screen").isVisible()) {
      await page.waitForTimeout(700);
      continue;
    }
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

    if (remote) {
      // Online room proposal-and-confirmation handoff
      if (await page.locator(".guide.is-incoming-screen").isVisible()) {
        await page.getByRole("button", { name: "Accept", exact: true }).click();
        await page.waitForTimeout(700);
        continue;
      }
      if (await remote.locator(".guide.is-incoming-screen").isVisible()) {
        await remote
          .getByRole("button", { name: "Accept", exact: true })
          .click();
        await page.waitForTimeout(700);
        continue;
      }
      if (!(await page.locator("[data-mediation-state='awaiting_local_confirmation']").isVisible())) {
        const option = page.locator(".option-card:enabled").first();
        if (await option.count()) {
          await option.click();
        } else {
          await page
            .getByLabel("Reply to mediator")
            .fill("INR 5000 including delivery");
          await page.getByRole("button", { name: "Send", exact: true }).click();
        }
      }
      const sendBtn = page.getByRole("button", { name: /^Send to Participant/i });
      await expect(sendBtn).toBeVisible({ timeout: 25000 });
      await sendBtn.click();
      await expect(page.locator(".guide.is-waiting-screen")).toBeVisible({
        timeout: 12000,
      });
      await expect(remote.locator(".guide.is-incoming-screen")).toBeVisible({
        timeout: 15000,
      });
      await remote.getByRole("button", { name: "Accept", exact: true }).click();
      await expect(page.locator(".guide.is-waiting-screen")).toHaveCount(0, {
        timeout: 15000,
      });
      await page.waitForTimeout(750);
      continue;
    }

    // In-person shared-device turn-taking flow
    if (!(await page.locator(".proposal").isVisible())) {
      const option = page.locator(".option-card:enabled").first();
      if (await option.count()) {
        await option.click();
      } else {
        await page
          .getByLabel("Reply to mediator")
          .fill("INR 5000 including delivery");
        await page.getByRole("button", { name: "Send", exact: true }).click();
      }
    }
    const approve = page.locator(".proposal .btn");
    await expect(approve).toBeVisible({ timeout: 25000 });
    const first = await approve.innerText();
    await approve.click();
    await expect(approve).toContainText(
      first.includes("Participant A") ? "Participant B" : "Participant A",
    );
    await approve.click();
    await expect(page.locator(".proposal")).toHaveCount(0, { timeout: 12000 });
    await page.waitForTimeout(750);
  }
  throw new Error("Mediation did not advance to review");
}
