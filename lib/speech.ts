import { sarvam, Problem } from "./api";
import { type Language, code } from "./languages";

export function chunks(text: string, max = 960) {
  const parts: string[] = [];
  let rest = text.trim();
  while (rest.length > max) {
    let end = Math.max(
      rest.lastIndexOf("\n", max),
      rest.lastIndexOf(". ", max - 1) + 1,
    );
    if (end < max / 2) end = rest.lastIndexOf(" ", max);
    if (end <= 0) end = max;
    parts.push(rest.slice(0, end));
    rest = rest.slice(end).trimStart();
  }
  if (rest) parts.push(rest);
  return parts;
}
export async function translate(
  text: string,
  language: Language,
  source: Language | "auto" = "en",
) {
  if (language === source) return text;
  const client = sarvam();
  const translated = await Promise.all(
    chunks(text).map(async (part) => {
      const request = (model: "mayura:v1" | "sarvam-translate:v1") => client.text.translate({
        input: part,
        source_language_code:
          source === "auto" ? "auto" : code(source, "translate"),
        target_language_code: code(language, "translate"),
        model,
        mode: "formal",
      });
      // Retry only the failed chunk, once, on a transient upstream error.
      const reply = await request("mayura:v1").catch(async (error: unknown) => {
        if (![500, 502, 503, 504].includes((error as {statusCode?: number})?.statusCode ?? 0)) throw error;
        await new Promise(resolve => setTimeout(resolve, 450));
        return request(source === "auto" ? "mayura:v1" : "sarvam-translate:v1");
      });
      if (!reply.translated_text?.trim())
        throw new Problem("Translation was empty. Try again.", 502);
      return reply.translated_text;
    }),
  );
  return translated.join("\n");
}

export async function speak(
  text: string,
  language: Language,
  codec: "mp3" | "wav" = "mp3",
) {
  const result = await sarvam().textToSpeech.convert({
    model: "bulbul:v4-flash",
    text,
    language_code: code(language, "speak"),
    speech_sample_rate: 16000,
    output_audio_codec: codec,
  });
  const data = result.audios?.[0];
  if (!data)
    throw new Problem("No audio was generated. Try shorter text.", 502);
  return Buffer.from(data, "base64");
}
export async function hear(file: File, language: Language, dictate: boolean) {
  if (
    !file.size ||
    file.size > 4000000 ||
    !/^audio\/(webm|mp4|wav|x-wav|ogg|mpeg|aac|flac|x-m4a)(;|$)/.test(file.type)
  )
    throw new Problem("Choose an audio clip under 4 MB.");
  if (dictate) {
    const result = await sarvam().dictate.transcribe({
      file,
      language_code: code(language, "dictate"),
      mode: "transcribe",
      model: "dictate-v1-2026-11-05",
      style: {
        rules:
          "Return only the corrected agreement term in English. Preserve every amount, unit, date and condition. Omit filler and instructions like change it to. Do not invent details.",
      },
    });
    if (!result.text?.trim())
      throw new Problem("No speech detected. Try again.", 422);
    return { text: result.text, degraded: !!result.degraded };
  }
  const result = await sarvam().speechToText.transcribe({
    file,
    model: "saaras:v4",
    mode: "transcribe",
    language_code: code(language, "speech"),
  });
  if (!result.transcript?.trim())
    throw new Problem("No speech detected. Try again.", 422);
  return { text: result.transcript, degraded: false };
}
