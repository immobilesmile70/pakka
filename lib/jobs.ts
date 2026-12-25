import { createHmac, timingSafeEqual } from "node:crypto";
import { Problem } from "./api";
type Purpose = "document" | "dub";
function mac(data: string) {
  const key = process.env.SARVAM_API_KEY;
  if (!key) throw new Problem("Jobs are not configured.", 503);
  return createHmac("sha256", key)
    .update("pakka:job:" + data)
    .digest("base64url");
}
export function ticket(purpose: Purpose, id: string) {
  const data = [purpose, id, Date.now() + 3600000].join(".");
  return data + "." + mac(data);
}
export function jobId(purpose: Purpose, token: unknown) {
  const invalid = new Problem(
    "Invalid or expired job. Please start again.",
    403,
  );
  if (typeof token !== "string" || token.length > 500) throw invalid;
  const [kind, id, expires, sig, ...extra] = token.split(".");
  if (
    kind !== purpose ||
    !/^[a-zA-Z0-9_-]+$/.test(id) ||
    !(Number(expires) > Date.now()) ||
    !sig ||
    extra.length
  )
    throw invalid;
  const expected = Buffer.from(mac([kind, id, expires].join("."))),
    actual = Buffer.from(sig);
  if (expected.length !== actual.length || !timingSafeEqual(actual, expected))
    throw invalid;
  return id;
}
