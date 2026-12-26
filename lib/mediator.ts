import { Problem } from "./api";
export function voiceConfig() {
  const {
    SARVAM_ORG_ID: org,
    SARVAM_WORKSPACE_ID: workspace,
    SARVAM_APP_ID: app,
  } = process.env;
  const key = process.env.SARVAM_VOICE_API_KEY?.trim();
  if (
    !org ||
    !workspace ||
    !app ||
    !key ||
    ![org, workspace, app].every((id) => /^[a-zA-Z0-9_-]{1,140}$/.test(id))
  )
    return null;
  return { org, workspace, app, key };
}
export async function signedSession() {
  const config = voiceConfig();
  if (!config) throw new Problem("The mediator has not been configured.", 503);
  const { org, workspace, app, key } = config;
  const response = await fetch(
    "https://apps.sarvam.ai/api/app-runtime/orgs/" +
      org +
      "/workspaces/" +
      workspace +
      "/apps/" +
      app +
      "/url?interaction_type=call",
    {
      headers: { "X-API-Key": key },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(12000),
    },
  );
  if (!response.ok)
    throw new Problem(
      "The mediator could not start. Check the agent version and permissions.",
      503,
    );
  const { url, reference_id } = await response.json();
  if (
    typeof url !== "string" ||
    !url.startsWith("wss://") ||
    typeof reference_id !== "string" ||
    !reference_id
  )
    throw new Problem("No valid session was returned.", 502);
  return { url, reference_id };
}

type Suggestion = { id: number; value: string };

// Restrict model output to a single verbatim excerpt per open issue.
export function spokenDrafts(
  speech: string,
  open: { id: number }[],
  suggestions: Suggestion[],
) {
  return suggestions.filter(
    ({ id, value }) =>
      open.some((row) => row.id === id) &&
      value.trim() &&
      value.length <= 300 &&
      speech.includes(value) &&
      suggestions.filter((item) => item.id === id).length === 1,
  );
}
