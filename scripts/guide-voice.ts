import { chromium, expect } from "@playwright/test";
import { resolve } from "node:path";
import { mkdirSync, writeFileSync } from "node:fs";
import { speak } from "../lib/speech";

async function main() {
  const url = process.argv[2] || "http://localhost:3000";
  mkdirSync(".local", { recursive: true });
  const wav = resolve(".local/guide.wav");
  const audio = await speak(
    "We agreed on fifty thousand rupees plus eighteen percent GST.",
    "en",
    "wav",
  );
  const padded = Buffer.concat([audio, Buffer.alloc(32000 * 5)]);
  padded.writeUInt32LE(padded.length - 8, 4);
  padded.writeUInt32LE(padded.length - 44, 40);
  writeFileSync(wav, padded);
  const browser = await chromium.launch({
    args: [
      "--use-fake-ui-for-media-stream",
      "--disable-webgl",
      "--use-fake-device-for-media-stream",
      "--use-file-for-fake-audio-capture=" + wav,
    ],
  });
  try {
    const page = await browser.newPage({
      permissions: ["microphone"],
      reducedMotion: "reduce",
      viewport: { width: 390, height: 844 },
    });
    await page.goto(url);
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await button("Try an example").click();
    await button("Record").click();
    await expect(button("Stop recording")).toBeVisible({ timeout: 15000 });
    await page.waitForTimeout(Math.ceil((audio.length * 1000) / 32000) + 500);
    await button("Stop recording").click();
    await expect(page.locator(".proposal")).toContainText("₹59,000", {
      timeout: 70000,
    });
    await button("Edit").click();
    await expect(page.getByRole("textbox", { name: /Agreed/ })).toHaveValue(
      /18/,
    );
    await button("Close").click();
    await page.locator(".proposal .btn").click();
    await expect(page.locator(".proposal .btn")).toContainText("Participant B");
    await page.locator(".proposal .btn").click();
    await expect(page.locator(".guide-kicker").first()).toContainText(
      "Revisions",
    );
    console.log(
      "Spoken GST correction, calculated preview, editor and turn-taking passed.",
    );
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e.message.slice(0, 500));
  process.exitCode = 1;
});
