import { chromium, expect } from "@playwright/test";
import { resolve } from "node:path";
import { existsSync } from "node:fs";
async function main() {
  const wav = resolve(".local/en.wav");
  if (!existsSync(wav))
    throw Error("Run npm run languages -- en to generate the test recording.");
  const browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-audio-capture=" + wav,
    ],
  });
  try {
    const page = await browser.newPage({ permissions: ["microphone"] });
    const requests: string[] = [];
    page.on("response", (r) => {
      const path = new URL(r.url()).pathname;
      if (path.startsWith("/api/")) {
        requests.push(path);
        console.log(path, r.status());
      }
    });
    await page.goto(process.argv[2] || "http://localhost:3000");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const stop = async () => {
      await expect(button("Stop recording")).toBeVisible({ timeout: 12000 });
      await page.waitForTimeout(3550);
      await button("Stop recording").click();
    };
    await button("Start an agreement").click();
    await button("Record").click();
    await stop();
    await expect(page.getByLabel("Participant A submission")).not.toHaveValue(
      "",
      { timeout: 40000 },
    );
    expect(requests).toEqual(["/api/recording"]);
    await button("Document").click();
    const quote = await browser.newPage();
    await quote.setContent(
      '<h1>Quotation</h1><p style="font-size:32px">20 chairs. Total INR 5000. Friday delivery.</p>',
    );
    await page.getByLabel("Document file").setInputFiles({
      name: "quotation.pdf",
      mimeType: "application/pdf",
      buffer: await quote.pdf(),
    });
    await button("Read document").click();
    await expect(page.getByLabel("Document text")).toHaveValue(/5000/, {
      timeout: 100000,
    });
    await button("Add evidence").click();
    await expect(page.getByLabel("Participant A submission")).toHaveValue(
      /Document evidence/,
    );
    await button("Next: Participant B").click();
    await page
      .getByLabel("Participant B submission")
      .fill("20 chairs for 6000 rupees with delivery on Friday.");
    await button("Review both sides").click();
    const comparison = page.waitForResponse(
      (r) => r.url().endsWith("/api/compare"),
      { timeout: 105000 },
    );
    await button("Continue to comparison").click();
    const reply = await comparison;
    if (!reply.ok()) throw Error((await reply.json()).error);
    await expect(button("Resolve differences")).toBeVisible({
      timeout: 100000,
    });
    expect(requests.some((s) => s.startsWith("/api/voice"))).toBe(false);
    await button("Resolve differences").click();
    await expect(button("Dictate correction")).toBeVisible({
      timeout: 20000,
    });
    if (process.argv.includes("--voice")) {
      await button("Talk to Mediator").click();
      const talk = page.locator("dialog").getByRole("button", {
        name: "Talk to Mediator",
        exact: true,
      });
      await expect(talk).toBeEnabled();
      let sentIssues = false,
        returnedAudio = false;
      page.on("websocket", (socket) => {
        socket.on("framesent", ({ payload }) => {
          if (
            typeof payload !== "string" ||
            !payload.includes("agent_variables")
          )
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
      await talk.click();
      try {
        await expect(
          page.getByText("In call with the AI mediator."),
        ).toBeVisible({ timeout: 30000 });
        await expect
          .poll(() => sentIssues && returnedAudio, { timeout: 20000 })
          .toBe(true);
        console.log(
          "Live mediator returned audio and the SDK sent unresolved terms.",
        );
      } finally {
        if (await button("End call").isVisible())
          await button("End call").click();
        await page.getByRole("button", { name: "Close", exact: true }).click();
      }
    }
    await button("Dictate correction").click();
    await stop();
    const field = page.getByLabel("Spoken correction");
    await expect(field).toBeVisible({ timeout: 45000 });
    const value = await field.inputValue();
    await button("Apply").click();
    await expect(
      page.getByRole("textbox", { name: /Agreed/ }),
    ).toHaveValue(value);
    expect(requests).not.toContain("/api/dub");
    await button("Translate recording").click();
    await page.getByLabel("Recording for dubbing").setInputFiles(wav);
    await expect(button("Translate recording")).toBeDisabled();
    await page.getByRole("checkbox").check();
    await expect(button("Translate recording")).toBeEnabled();
    if (process.argv.includes("--dub")) {
      await button("Translate recording").click();
      await expect(
        page.getByRole("link", { name: "Open translated audio" }),
      ).toBeVisible({ timeout: 320000 });
      await expect
        .poll(
          () =>
            page
              .locator("audio")
              .evaluate((e) => (e as HTMLAudioElement).readyState),
          { timeout: 30000 },
        )
        .toBeGreaterThanOrEqual(2);
    }
    console.log(
      "Microphone, transcription, document evidence, dictation and permission checks passed",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 550));
  process.exitCode = 1;
});
