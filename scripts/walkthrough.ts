import { chromium, expect, type Page } from "@playwright/test";

const url = process.argv[2] || "http://localhost:3000";
const idle = { timeout: 18_000 };
const hint = (p: Page) => p.locator(".idle-hint");
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });

async function checkFocus(p: Page) {
  const input = p.locator(".reply :is(input, textarea)");
  await input.focus();
  await expect(input).toHaveCSS("outline-style", "none");
  await expect(p.locator(".reply")).toHaveCSS("outline-style", "none");
}

async function classic(p: Page) {
  const enter = async () => {
    await p.goto(url);
    await p.getByRole("button", { name: /In person/ }).click();
    await checkFocus(p);
  };
  await enter();
  const input = p.getByLabel("Participant A submission");
  await expect(hint(p)).toHaveCount(0);
  await input.fill("50 invitations, delivered on Friday. ".repeat(8));
  await expect(hint(p)).toContainText("hand over", idle);
  await expect(input).toBeFocused();
  expect(
    await p.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await button(p, "Next: Participant B").click();
  const second = p.getByLabel("Participant B submission");
  await expect(second).toHaveValue("");
  await expect(hint(p)).toHaveCount(0);
  await second.fill("50 invitations for Monday");
  await button(p, "Review both sides").click();
  await expect(button(p, "Continue to comparison")).toBeEnabled();
  await enter();
  await p.waitForTimeout(13000);
  await expect(hint(p)).toHaveCount(0);
  console.log(
    "PASS classic input, private handoff and ignored tip stays gone after reload",
  );
}

async function demo(p: Page) {
  await p.goto(url);
  await button(p, "Try an example").click();
  await checkFocus(p);
  await expect(hint(p)).toContainText("compromise", idle);
  await p.locator(".option-card").first().click();
  const action = p.locator(".approval-turn .btn");
  await expect(action).toContainText("Participant A");
  await action.click();
  await expect(action).toContainText("Participant B");
  await expect(action).toBeEnabled();
  await expect(p.locator(".proposal [role=status]")).toContainText(
    "Participant A agreed",
  );
  await action.click();
  await expect(p.locator(".resolved-seal")).toBeVisible();
  await expect(p.locator(".guide .reply")).toBeVisible();
  await p.waitForTimeout(13000);
  await expect(hint(p)).toHaveCount(0);
  console.log(
    "PASS demo approval switches sides and the same tip stays gone on the next issue",
  );
}

async function online(p: Page) {
  await p.goto(url);
  await p.getByRole("button", { name: /Online room/ }).click();
  await expect(hint(p)).toContainText("title blank", idle);
  await button(p, "Create room").click();
  await button(p, "Continue to my account").click();
  const input = p.getByLabel("Participant A submission");
  await expect(input).toBeVisible();
  await input.fill("100 printed invitations");
  await expect(hint(p)).toContainText("private preview", idle);
  await hint(p).locator("button").click();
  await expect(hint(p)).toHaveCount(0);
  // The room is local. Only the private model preview is simulated.
  await p.route("**/api/mediation/guide", (route) =>
    route.fulfill({ json: { points: ["100 printed invitations"] } }),
  );
  await button(p, "Review my account").click();
  await expect(hint(p)).toContainText("before you lock", idle);
  console.log(
    "PASS room setup, private input, tip dismissal and simulated account review",
  );
}

async function main() {
  if (!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(url))
    throw Error("Use an isolated local test server.");
  const browser = await chromium.launch({
    args: ["--disable-webgl", "--disable-background-timer-throttling"],
  });
  try {
    const pages = await Promise.all(
      [390, 1280, 1280].map((width) =>
        browser.newPage({
          viewport: { width, height: width === 390 ? 844 : 720 },
        }),
      ),
    );
    const errors: string[] = [];
    for (const p of pages) p.on("pageerror", (e) => errors.push(e.name));
    await Promise.all([classic(pages[0]), demo(pages[1]), online(pages[2])]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(String(e).slice(0, 500));
  process.exitCode = 1;
});
