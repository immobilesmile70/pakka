import { compare, submissions } from "../../../lib/compare";
import { endpoint, input } from "../../../lib/api";
export const maxDuration = 120;
export const POST = endpoint(
  async (req) => compare(await input(req, submissions)),
  6,
);
