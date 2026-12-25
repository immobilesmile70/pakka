import { z } from "zod";
import { endpoint, input } from "../../../lib/api";
import { languageIds } from "../../../lib/languages";
import { translate } from "../../../lib/speech";
export const POST = endpoint(async (req) => {
  const { text, language } = await input(
    req,
    z.object({
      text: z.string().trim().min(1).max(5800),
      language: z.enum(languageIds),
    }),
  );
  return { text: await translate(text, language) };
}, 25);
