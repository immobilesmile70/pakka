import { spokenDrafts } from "../../../lib/mediator";
import { z } from "zod";
import { endpoint, input } from "../../../lib/api";
import { structured } from "../../../lib/compare";

const request = z.object({
  speech: z.string().trim().min(2).max(2000),
  open: z
    .array(
      z.object({
        id: z.number().int().nonnegative(),
        topic: z.string().max(300),
        a: z.string().max(600),
        b: z.string().max(600),
      }),
    )
    .min(1)
    .max(24),
});
const output = z.object({
  suggestions: z.array(z.object({ id: z.number().int(), value: z.string() })),
});

export const POST = endpoint(async (req) => {
  const data = await input(req, request);
  const result = await structured(
    "sarvam-105b",
    output,
    `Find explicit decisions spoken by the participants in speech about the open issues. Only return a suggestion when the speaker clearly states the agreed outcome and its topic is unambiguous. Ignore questions, suggestions, uncertainty, rejections, conditions, past offers and comparisons. Never infer agreement from the open issues or a bare yes. For each resolved issue use its numeric id and copy the exact agreed value as a contiguous quote from speech in the original language, including units and qualifiers. No paraphrases or conversions. When the decision is explicit but quoting only a number might change its formatting, copy the complete decision sentence literally, preserving punctuation, currency symbols, spaces and digits exactly as found in speech. Match a stated total price to the open price topic even if neither original amount matches. If none, return {"suggestions":[]}. Example speech "We both agree on a price of five hundred rupees." gives value "five hundred rupees".`,
    data,
    "Copy values verbatim, including the original script and number formatting.",
  );
  return {
    suggestions: spokenDrafts(data.speech, data.open, result.suggestions),
  };
}, 24);
