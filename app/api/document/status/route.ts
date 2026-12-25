import { z } from "zod";
import { endpoint, input } from "../../../../lib/api";
import { readDocument } from "../../../../lib/documents";
export const POST = endpoint(
  async (req) =>
    readDocument((await input(req, z.object({ ticket: z.string() }))).ticket),
  50,
);
