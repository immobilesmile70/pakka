import { languageIds, type Language } from "../lib/languages";
import { hear, speak, translate } from "../lib/speech";
import { extract } from "../lib/compare";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const tests: Record<Language, [string, RegExp]> = {
  en: ["The price is 5000 rupees.", /[a-z]/i],
  hi: ["कीमत 5000 रुपये है।", /\p{Script=Devanagari}/u],
  gu: ["કિંમત 5000 રૂપિયા છે.", /\p{Script=Gujarati}/u],
  mr: ["किंमत 5000 रुपये आहे.", /\p{Script=Devanagari}/u],
  bn: ["দাম 5000 টাকা।", /\p{Script=Bengali}/u],
  pa: ["ਕੀਮਤ 5000 ਰੁਪਏ ਹੈ।", /\p{Script=Gurmukhi}/u],
  ta: ["விலை 5000 ரூபாய்.", /\p{Script=Tamil}/u],
  te: ["ధర 5000 రూపాయలు.", /\p{Script=Telugu}/u],
  kn: ["ಬೆಲೆ 5000 ರೂಪಾಯಿ.", /\p{Script=Kannada}/u],
  ml: ["വില 5000 രൂപയാണ്.", /\p{Script=Malayalam}/u],
  or: ["ମୂଲ୍ୟ 5000 ଟଙ୍କା।", /\p{Script=Oriya}/u],
};
const hasAmount = (value: string) =>
  value.replace(/[, ]/g, "").includes("5000");
async function check(id: Language) {
  const [text, script] = tests[id];
  const record: Record<string, unknown> = { text };
  const run = async (step: string, task: () => Promise<unknown>) => {
    try {
      record[step] = await task();
    } catch (err) {
      const e = err as {
        statusCode?: number;
        name: string;
        body?: { request_id?: string };
      };
      record[step] = {
        error: e.name,
        status: e.statusCode,
        request_id: e.body?.request_id,
      };
      process.exitCode = 1;
    }
  };
  await run("input", async () => {
    const rows = await extract({
      a: { text, language: id },
      b: { text: "The cost is 6000 rupees.", language: "en" },
    });
    assert(
      rows.some(
        (row) => hasAmount(row.a) && row.b.replace(/,/g, "").includes("6000"),
      ),
    );
    return rows;
  });
  await run("translation", async () => {
    const result = await translate(
      "The price is 5000 rupees. When is delivery?",
      id,
    );
    assert(script.test(result) && hasAmount(result));
    return result;
  });
  await run("output", async () => {
    const bytes = await speak(
      typeof record.translation === "string" ? record.translation : text,
      id,
      "wav",
    );
    assert(
      bytes.length > 5000 &&
        bytes.subarray(0, 4).toString() === "RIFF" &&
        bytes.subarray(8, 12).toString() === "WAVE",
    );
    const file = new File([new Uint8Array(bytes)], id + ".wav", {
      type: "audio/wav",
    });
    writeFileSync(".local/" + id + ".wav", bytes);
    await run("saaras", async () => {
      const transcript = await hear(file, id, false);
      assert(script.test(transcript.text));
      return transcript.text;
    });
    await run("dictate", async () => {
      const r = await hear(file, id, true);
      assert(!r.degraded);
      return r.text;
    });
    return bytes.length;
  });
  console.log(id, JSON.stringify(record));
  writeFileSync(".local/" + id + ".json", JSON.stringify(record, null, 2));
}
async function main() {
  mkdirSync(".local", { recursive: true });
  for (const id of languageIds)
    if (process.argv.length === 2 || process.argv.includes(id)) await check(id);
}
main().catch(() => {
  console.error("Language check failed");
  process.exitCode = 1;
});
