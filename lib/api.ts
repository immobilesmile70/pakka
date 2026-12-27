import { SarvamAIClient } from "sarvamai";
import { z } from "zod";
import {
  checkRateLimit,
  rateLimitHeaders,
  type RateTier,
} from "./rate-limit";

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

export function isSameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin || origin === "null") return false;
  try {
    return new URL(origin).host === req.headers.get("host");
  } catch {
    return false;
  }
}

export type EndpointOptions = {
  tier?: RateTier;
  devicePerMin?: number;
  ipPerMin?: number;
  scopeKey?: string;
};

function resolveRateOptions(limitOrOpts: number | EndpointOptions) {
  if (typeof limitOrOpts === "object") {
    return {
      tier: limitOrOpts.tier ?? "default",
      devicePerMin: limitOrOpts.devicePerMin,
      ipPerMin: limitOrOpts.ipPerMin,
      scopeKey: limitOrOpts.scopeKey,
    };
  }
  // Keep legacy numeric call sites generous for judges on shared NATs while
  // still protecting costly routes from burst/hourly/daily draining.
  const tier: RateTier =
    limitOrOpts >= 100
      ? "poll"
      : limitOrOpts >= 35
        ? "room"
        : limitOrOpts <= 6
          ? "media"
          : "ai";
  return {
    tier,
    devicePerMin: Math.max(limitOrOpts, tier === "media" ? 20 : 40),
    ipPerMin: Math.max(limitOrOpts * 4, tier === "media" ? 80 : 160),
    scopeKey: undefined,
  };
}

function guardRequest(req: Request) {
  const sameOriginGet =
    req.method === "GET" && req.headers.get("sec-fetch-site") === "same-origin";
  if (!sameOriginGet && !isSameOrigin(req))
    throw new Problem("Use this feature from PAKKA.", 403);
  if (Number(req.headers.get("content-length")) > 4200000)
    throw new Problem("Files must be smaller than 4 MB.", 413);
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
  limitOrOptions: number | EndpointOptions = 12,
) {
  return async (req: Request) => {
    let rlHeaders: Record<string, string> = {};
    try {
      guardRequest(req);
      const rl = await checkRateLimit(req, resolveRateOptions(limitOrOptions));
      rlHeaders = rateLimitHeaders(rl);
      if (!rl.allowed) {
        return Response.json(
          {
            error:
              rl.scope === "ip"
                ? "Too many requests from this network. Please wait a moment and try again."
                : "Too many requests from this device. Please wait a moment and try again.",
          },
          { status: 429, headers: { "Cache-Control": "no-store", ...rlHeaders } },
        );
      }
      const result = await handler(req);
      if (result instanceof Response) {
        for (const [k, v] of Object.entries(rlHeaders)) {
          result.headers.set(k, v);
        }
        return result;
      }
      return Response.json(result, {
        headers: { "Cache-Control": "no-store", ...rlHeaders },
      });
    } catch (err) {
      const problem = publicError(err);
      return Response.json(
        { error: problem.message },
        { status: problem.status, headers: { "Cache-Control": "no-store", ...rlHeaders } },
      );
    }
  };
}

export async function input<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) throw new Problem("Check the fields and their length.");
  return parsed.data;
}
