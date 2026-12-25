import { z } from "zod";
import { endpoint, input } from "../../../../lib/api";
import { readDub } from "../../../../lib/dub";
export const POST = endpoint(
  async (req) =>
    readDub((await input(req, z.object({ ticket: z.string() }))).ticket),
  30,
);
