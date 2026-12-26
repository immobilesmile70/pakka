import { endpoint } from "../../../lib/api";
import { startDub } from "../../../lib/dub";
export const maxDuration = 60;
export const POST = endpoint(async (req) => startDub(await req.formData()), 2);
