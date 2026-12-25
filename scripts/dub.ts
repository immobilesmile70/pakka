import { startDub, readDub } from "../lib/dub";
import { speak, hear } from "../lib/speech";
import { setTimeout as wait } from "node:timers/promises";
async function main() {
  const bytes = await speak(
    "The chairs will be delivered on Friday. The total price is five thousand rupees.",
    "en",
    "wav",
  );
  const body = new FormData();
  body.set(
    "file",
    new File([new Uint8Array(bytes)], "quote.wav", { type: "audio/wav" }),
  );
  body.set("source", "en");
  body.set("target", "hi");
  body.set("permission", "yes");
  const job = await startDub(body);
  console.log("Preset voice verified.", job.status);
  for (let i = 0; i < 90; i++) {
    await wait(5000);
    const result = await readDub(job.ticket);
    console.log(result.status, result.progress || "");
    if (result.error) throw Error(result.error);
    if (result.url) {
      const file = await fetch(result.url);
      if (!file.ok) throw Error("Download failed");
      const audio = await file.arrayBuffer();
      const { text } = await hear(
        new File([audio], "dub.wav", { type: "audio/wav" }),
        "hi",
        false,
      );
      console.log("WAV bytes", audio.byteLength, "Transcription", text);
      if (!/\p{Script=Devanagari}/u.test(text))
        throw Error("No Hindi transcript");
      return;
    }
  }
  throw Error("Timeout");
}
main().catch((e) => {
  console.error(
    e.name,
    e.statusCode,
    e.body?.request_id,
    e.body?.error?.code,
    e.body?.message?.slice(0, 120) ?? e.message?.split("\n")[0].slice(0, 90),
  );
  process.exitCode = 1;
});
