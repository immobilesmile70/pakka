import { endpoint, Problem } from "../../../lib/api";
import { languageIds, type Language } from "../../../lib/languages";
import { startDocument } from "../../../lib/documents";
export const maxDuration = 60;
export const POST = endpoint(async (req) => {
  const form = await req.formData();
  const file = form.get("file");
  const language = form.get("language") as Language;
  if (!(file instanceof File) || !languageIds.includes(language))
    throw new Problem("Choose a document and language.");
  return startDocument(file, language);
}, 4);
