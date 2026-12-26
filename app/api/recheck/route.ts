import { z } from "zod";
import { endpoint, input } from "../../../lib/api";
import { recheckTerm } from "../../../lib/compare";

const schema = z.object({
  topic: z.string().trim().min(1).max(200),
  a: z.string().max(600),
  b: z.string().max(600),
  value: z.string().max(400),
  siblings: z
    .array(
      z.object({
        topic: z.string().max(200),
        value: z.string().max(400),
      }),
    )
    .max(16)
    .default([]),
});

export const maxDuration = 30;
export const POST = endpoint(
  async (req) => recheckTerm(await input(req, schema)),
  24,
);
