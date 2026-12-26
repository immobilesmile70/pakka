import { chromium, expect } from "@playwright/test";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { speak } from "../lib/speech";
async function main() {
  mkdirSync(".local", { recursive: true });
  const wav = resolve(".local/voice.wav");
  const speech = await speak(
    "Please tell us both prices in the disagreement. What amounts did each participant mention?",
    "en",
    "wav",
  );
  const decision = await speak(
    "We both agree that the final price is five thousand five hundred rupees.",
    "en",
    "wav",
  );
  // Leave room for the greeting and keep Chromium from looping during the reply.
  if (
    [speech, decision].some(
      (wav) =>
        wav.toString("ascii", 36, 40) !== "data" ||
        wav.readUInt32LE(28) !== 32000,
    )
  )
    throw Error("Expected 16 kHz mono PCM WAV");
  const audio = Buffer.concat([
    speech.subarray(0, 44),
    Buffer.alloc(32000 * 3),
    speech.subarray(44),
    Buffer.alloc(32000 * 9),
    decision.subarray(44),
    Buffer.alloc(32000 * 48),
  ]);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.writeUInt32LE(audio.length - 44, 40);
  writeFileSync(wav, audio);
  const browser = await chromium.launch({
    args: [
      "--disable-background-timer-throttling",
      "--disable-renderer-backgrounding",
      "--disable-backgrounding-occluded-windows",
      "--disable-webgl",
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-audio-capture=" + wav,
    ],
  });
  try {
    const page = await browser.newPage({
      reducedMotion: "reduce",
      permissions: ["microphone"],
    });
    const requests: string[] = [];
    page.on("request", (request) => {
      requests.push(new URL(request.url()).pathname);
    });
    await page.goto(process.argv[2] || "http://localhost:3000");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Try an example").click();
    await button("Continue to comparison").click();
    await expect(button("Resolve differences")).toBeVisible({
      timeout: 100000,
    });

    expect(requests.some((path) => path.startsWith("/api/voice"))).toBe(false);
    await button("Talk to Mediator").click();
    const talk = page.locator(".mediator-panel").getByRole("button", {
      name: "Start call",
      exact: true,
    });
    await expect(talk).toBeEnabled();

    let sentIssues = false,
      returnedAudio = false;
    page.on("websocket", (socket) => {
      socket.on("framesent", ({ payload }) => {
        if (typeof payload !== "string" || !payload.includes("agent_variables"))
          return;
        const issues = JSON.parse(payload).agent_variables?.unresolved_issues;
        sentIssues =
          typeof issues === "string" &&
          issues.includes("Participant A") &&
          issues.includes("Participant B");
      });
      socket.on("framereceived", ({ payload }) => {
        if (
          typeof payload === "string" &&
          payload.includes("server.media.audio_chunk")
        )
          returnedAudio = true;
      });
    });
    expect(
      requests.some(
        (path) => path.startsWith("/api/voice") || path === "/api/mediation",
      ),
    ).toBe(false);
    await talk.click();
    try {
      await expect(page.getByText("Mic live")).toBeVisible({ timeout: 30000 });
      await button("Resolve differences").click();
      await expect(page.locator(".stage--clarify")).toBeVisible();
      await page.locator(".clarify-question").click();
      await page.setViewportSize({ width: 390, height: 844 });
      await button("Minimize mediator").click();
      await expect(button("End call")).toBeVisible();
      await expect(page.locator(".med-scroll")).toBeHidden();
      await button("Expand mediator").click();
      await expect
        .poll(() => sentIssues && returnedAudio, { timeout: 20000 })
        .toBe(true);
      console.log(
        "Live mediator returned audio and the SDK sent unresolved terms.",
      );
      await expect
        .poll(
          async () => {
            const reply = (
              await page
                .locator(".mediator-log [data-speaker=bot]")
                .allTextContents()
            )
              .join(" ")
              .toLowerCase()
              .replaceAll(",", "");
            return (
              /5000|(5|five) thousand/.test(reply) &&
              /6000|(6|six) thousand/.test(reply)
            );
          },
          {
            timeout: 45000,
            message:
              "Mediator should identify both prices without hearing them in the question",
          },
        )
        .toBe(true);
      console.log("Mediator named both disputed amounts.");
      const draft = page.locator(".med-draft");
      await expect(draft).toBeVisible({ timeout: 55000 });
      await expect(draft).toContainText(
        /5,?500|five thousand five hundred|5 thousand 5 hundred/i,
      );
      const issue = page
        .locator(".med-issue")
        .filter({ hasText: /5,?000|5 thousand/i })
        .first();
      await issue.click();
      const input = page.getByRole("textbox", { name: /Agreed/ });
      await expect(input).toHaveValue("");
      await button("Expand mediator").click();
      const value = await draft.locator("strong").innerText();
      await draft.getByRole("button", { name: "Apply" }).click();
      await expect(input).toHaveValue(value);
      await expect(page.locator(".med-issue.is-done")).toContainText(value);
      await expect(button("End call")).toBeVisible();
      await expect(page.locator(".clarify-badge")).toContainText("Resolved");
      await expect
        .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
        .toBeLessThanOrEqual(390);
      console.log(
        "Live draft reviewed and applied while the call remained open.",
      );
    } finally {
      if (await button("End call").isVisible())
        await button("End call").click();
      await button("Close mediator").click({ timeout: 3000 });
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 750));
  process.exitCode = 1;
});
