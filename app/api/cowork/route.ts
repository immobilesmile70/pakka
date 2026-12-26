import { endpoint, input } from "../../../lib/api";
import { checklistRequest, createChecklist } from "../../../lib/cowork";

export const maxDuration = 120;
export const POST = endpoint(
  async (req) => createChecklist(await input(req, checklistRequest)),
  4,
);
