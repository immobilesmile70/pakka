import { z } from "zod";
import { endpoint, input } from "../../../lib/api";
import { languageIds } from "../../../lib/languages";
import { speak } from "../../../lib/speech";
export const POST = endpoint(async (req) => {
  const { text, language } = await input(
    req,
    z.object({
      text: z.string().trim().min(1).max(2400),
      language: z.enum(languageIds),
    }),
  );
  const bytes = await speak(text, language);
  return new Response(new Uint8Array(bytes), {
    headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
  });
});
