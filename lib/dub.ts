import { sarvam, Problem } from "./api";
import { code, languageIds, type Language } from "./languages";
import { ticket, jobId } from "./jobs";

export function dubOptions(source: Language, target: Language) {
  if (
    !languageIds.includes(source) ||
    !languageIds.includes(target) ||
    source === target
  )
    throw new Problem("Choose different recording and output languages.");
  return {
    src_lang: code(source, "dub"),
    target_langs: [code(target, "dub")],
    export_options: ["audio" as const],
    voice_cloning: false,
    num_speakers: 1,
    voice_id: "ishita",
    editor_flow: false,
  };
}
export async function startDub(data: FormData) {
  if (data.get("permission") !== "yes")
    throw new Problem(
      "Permission to translate this recording is required.",
      403,
    );
  const file = data.get("file");
  if (
    !(file instanceof File) ||
    file.size < 12 ||
    file.size > 4000000 ||
    ![
      "audio/mpeg",
      "audio/mp4",
      "audio/x-m4a",
      "audio/wav",
      "audio/x-wav",
    ].includes(file.type)
  )
    throw new Problem("Use a WAV, MP3 or M4A file up to 4 MB.");
  const head = Buffer.from(await file.slice(0, 12).arrayBuffer());
  const isWav =
    head.subarray(0, 4).toString("ascii") === "RIFF" &&
    head.subarray(8, 12).toString("ascii") === "WAVE";
  const isMp3 =
    head.subarray(0, 3).toString("ascii") === "ID3" ||
    (head[0] === 0xff && (head[1] & 0xe0) === 0xe0);
  const isM4a = head.subarray(4, 8).toString("ascii") === "ftyp";
  if (!isWav && !isMp3 && !isM4a)
    throw new Problem("File contents do not match a valid WAV, MP3, or M4A recording.");
  const options = dubOptions(
    data.get("source") as Language,
    data.get("target") as Language,
  );
  const api = sarvam().dubbing;
  const { data: job } = await api.create(options);
  if (job.voice_cloning !== false || !job.upload_url?.startsWith("https://"))
    throw new Problem(
      "Could not verify that voice cloning is disabled. Nothing was uploaded.",
      502,
    );
  const uploaded = await fetch(job.upload_url, {
    method: "PUT",
    headers: { "Content-Type": file.type, "x-ms-blob-type": "BlockBlob" },
    body: file,
    redirect: "error",
    signal: AbortSignal.timeout(30000),
  });
  if (!uploaded.ok)
    throw new Problem("The recording could not be uploaded.", 502);
  await api.start(job.job_id);
  return { status: "queued", ticket: ticket("dub", job.job_id) };
}
export async function readDub(token: string) {
  const id = jobId("dub", token);
  const api = sarvam().dubbing;
  const { data: live } = await api.getLiveStatus(id);
  const { status } = live;
  if (["failed", "deleted"].includes(status))
    return {
      status,
      error: "Dubbing failed. Use a clear recording of one speaker.",
    };
  if (!["completed", "partial_failure"].includes(status))
    return {
      status: live.current_step_label || status,
      progress: Math.round(live.progress) + "%",
    };
  const { data } = await api.getExportStatus(id);
  const audio = data.exports.find(
    (f) => f.export_type === "audio" && !f.is_stale,
  );
  if (
    audio?.status === "completed" &&
    audio.download_url?.startsWith("https://")
  )
    return { status, url: audio.download_url };
  if (audio?.status === "failed" || (!audio && status === "partial_failure"))
    return { status, error: "Could not export translated audio." };
  return { status: "Rendering translated audio" };
}
