import { SarvamAIClient } from "sarvamai";
import { z } from "zod";

export class Problem extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}

export function sarvam() {
  const key = process.env.SARVAM_API_KEY?.trim();
  if (!key) throw new Problem("Sarvam is not configured on this server.", 503);
  return new SarvamAIClient({
    apiSubscriptionKey: key,
    maxRetries: 0,
    timeoutInSeconds: 55,
  });
}

const traffic = new Map<string, { count: number; until: number }>();
export function isSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}
function guard(req: Request, limit: number) {
  const sameOriginGet =
    req.method === "GET" && req.headers.get("sec-fetch-site") === "same-origin";
  if (!sameOriginGet && !isSameOrigin(req))
    throw new Problem("Use this feature from PAKKA.", 403);
  if (Number(req.headers.get("content-length")) > 4200000)
    throw new Problem("Files must be smaller than 4 MB.", 413);
  const now = Date.now();
  for (const [id, bucket] of traffic)
    if (bucket.until <= now) traffic.delete(id);
  const forwarded = req.headers.get("x-vercel-forwarded-for");
  const ip =
    (forwarded ? forwarded.split(",")[0]?.trim() : "") ||
    req.headers.get("x-real-ip") ||
    "local";
  const id = ip + new URL(req.url).pathname;
  const bucket = traffic.get(id) ?? { count: 0, until: now + 60000 };
  traffic.set(id, bucket);
  if (++bucket.count > limit)
    throw new Problem("Please wait a minute and try again.", 429);
}

export function publicError(err: unknown) {
  if (err instanceof Problem) return err;
  const name = (err as { name?: string })?.name;
  if (name === "AbortError" || name === "TimeoutError")
    return new Problem(
      "The request took too long. Please try again with shorter text.",
      504,
    );
  const status = (err as { statusCode?: number })?.statusCode;
  if (status === 429)
    return new Problem("Sarvam is busy. Please try again shortly.", 429);
  if (status === 402)
    return new Problem("The server has run out of Sarvam credits.", 503);
  if (status === 401 || status === 403)
    return new Problem(
      "This service is unavailable with the current server credentials.",
      503,
    );
  if (status === 400 || status === 422)
    return new Problem(
      "Sarvam could not process this input. Check its length and format.",
      422,
    );
  return new Problem(
    "Could not get a valid result from Sarvam. Please retry.",
    502,
  );
}

export function endpoint(
  handler: (req: Request) => Promise<unknown>,
  limit = 12,
) {
  return async (req: Request) => {
    try {
      guard(req, limit);
      const result = await handler(req);
      if (result instanceof Response) return result;
      return Response.json(result, {
        headers: { "Cache-Control": "no-store" },
      });
    } catch (err) {
      const problem = publicError(err);
      return Response.json(
        { error: problem.message },
        { status: problem.status },
      );
    }
  };
}
export async function input<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new Problem("Check the fields and their length.");
  return parsed.data;
}
