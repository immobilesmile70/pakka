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
  // Leave room for the greeting and keep Chromium from looping during the reply.
  if (
    speech.toString("ascii", 36, 40) !== "data" ||
    speech.readUInt32LE(28) !== 32000
  )
    throw Error("Expected 16 kHz mono PCM WAV");
  const audio = Buffer.concat([
    speech.subarray(0, 44),
    Buffer.alloc(32000 * 9),
    speech.subarray(44),
    Buffer.alloc(32000 * 40),
  ]);
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.writeUInt32LE(audio.length - 44, 40);
  writeFileSync(wav, audio);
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
    await button("Resolve differences").click();
    await expect(page.locator(".stage--clarify")).toBeVisible();
    expect(requests.some((path) => path.startsWith("/api/voice"))).toBe(false);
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
    await talk.click();
    try {
      await expect(page.getByText("In call with the AI mediator.")).toBeVisible(
        { timeout: 30000 },
      );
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
              await page.locator(".mediator-log p").allTextContents()
            )
              .filter((line) => line.startsWith("bot"))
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
    } finally {
      if (await button("End call").isVisible())
        await button("End call").click();
      await page.getByRole("button", { name: "Close", exact: true }).click();
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 750));
  process.exitCode = 1;
});
