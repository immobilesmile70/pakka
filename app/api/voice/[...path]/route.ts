import { endpoint, Problem } from "../../../../lib/api";
import { signedSession } from "../../../../lib/mediator";
export const dynamic = "force-dynamic";
export const GET = endpoint(async (req) => {
  const url = new URL(req.url);
  // Only the SDK's single fixed route is permitted. No client-controlled
  // upstream IDs or forwarded query strings.
  if (
    url.pathname !==
      "/api/voice/orgs/pakka/workspaces/shared/apps/mediator/url" ||
    url.search !== "?interaction_type=call" ||
    req.headers.get("x-pakka-voice") !== "call"
  )
    throw new Problem("Invalid voice request.", 403);
  return signedSession();
}, 3);
