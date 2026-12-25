import { Problem, sarvam } from "./api";
import { code, type Language } from "./languages";
import { ticket, jobId } from "./jobs";
import { z } from "zod";

export async function startDocument(file: File, language: Language) {
  const formats: Record<string, string> = {
    "image/jpeg": "ffd8ff",
    "image/png": "89504e470d0a1a0a",
    "application/pdf": "255044462d",
  };
  const prefix = Buffer.from(await file.slice(0, 8).arrayBuffer()).toString(
    "hex",
  );
  if (
    !file.size ||
    file.size > 4000000 ||
    !formats[file.type] ||
    !prefix.startsWith(formats[file.type])
  )
    throw new Problem("Use a PDF, JPG or PNG up to 4 MB.");
  const res = await sarvam().docAi.parse({
    file: [file],
    language: code(language, "document"),
    content_type: "mixed",
    model: "sarvam-vision-v1",
    output_format: "json",
    auto_orient: true,
  });
  return { ticket: ticket("document", res.job_id), status: res.status };
}
const block = z.object({
  text: z.string().nullish(),
  reading_order: z.number().optional(),
});
const parsed = z.object({
  documents: z.array(
    z.object({
      pages: z
        .array(z.object({ blocks: z.array(block).optional() }))
        .optional(),
    }),
  ),
});
export async function readDocument(token: string) {
  const id = jobId("document", token);
  const api = sarvam().docAi;
  const { status, usage } = await api.getStatus(id);
  if (["failed", "rejected"].includes(status))
    return {
      status,
      error: "Document was " + status + ". Try a clearer copy.",
    };
  if (!["completed", "partially_completed"].includes(status))
    return {
      status,
      progress: usage?.pages_total
        ? [usage.pages_processed ?? 0, usage.pages_total].join("/") + " pages"
        : "",
    };
  const result = parsed.parse(await api.getResults(id));
  const text = result.documents
    .flatMap((doc) => doc.pages ?? [])
    .flatMap((page) =>
      (page.blocks ?? [])
        .sort((a, b) => (a.reading_order ?? 0) - (b.reading_order ?? 0))
        .map((b) =>
          b.text
            ?.replace(/<\/?(?:table|thead|tbody|tr|td|th)\b[^>]*>/gi, " ")
            .trim(),
        ),
    )
    .filter(Boolean)
    .join("\n");
  if (!text)
    return { status: "failed", error: "No readable text. Try a clearer copy." };
  return { status, text: text.slice(0, 30000), truncated: text.length > 30000 };
}
