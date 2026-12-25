import { chromium } from "@playwright/test";
import { readDocument, startDocument } from "../lib/documents";
import assert from "node:assert/strict";
import { setTimeout as wait } from "node:timers/promises";
async function main() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 850, height: 400 },
    });
    await page.setContent(
      '<main style="padding:60px;font:32px Arial"><h1>Quotation 41</h1>20 wooden chairs. Total INR 5000.<br>Delivery included on Friday.</main>',
    );
    for (const ext of ["pdf", "jpeg"]) {
      const bytes =
        ext === "pdf"
          ? await page.pdf({ format: "A4" })
          : await page.screenshot({ type: "jpeg" });
      const file = new File([new Uint8Array(bytes)], "quote." + ext, {
        type: ext === "pdf" ? "application/pdf" : "image/jpeg",
      });
      const job = await startDocument(file, "en");
      console.log(ext, job.status);
      for (let i = 0; i < 40; i++) {
        await wait(4000);
        const result = await readDocument(job.ticket);
        console.log(ext, result.status, result.text);
        if (result.error) throw Error(result.error);
        if (result.text) {
          assert(result.text.includes("5000"));
          break;
        }
        if (i === 39) throw Error("Timeout");
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(
    e.name,
    e.statusCode,
    e.body?.request_id,
    e.body?.error?.code,
    e.message?.slice(0, 100),
  );
  process.exitCode = 1;
});
