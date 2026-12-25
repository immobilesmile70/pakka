import { endpoint, Problem } from "../../../lib/api";
import { hear } from "../../../lib/speech";
import { languageIds, type Language } from "../../../lib/languages";
export const POST = endpoint(async (req) => {
  const data = await req.formData();
  if (data.get("permission") !== "yes")
    throw new Problem("Permission to process this audio is required.", 403);
  const file = data.get("file");
  const language = data.get("language") as Language;
  const mode = data.get("mode");
  if (
    !(file instanceof File) ||
    !languageIds.includes(language) ||
    !(mode === "dictate" || mode === "speech")
  )
    throw new Problem("Choose an audio clip and language.");
  return hear(file, language, mode === "dictate");
});
