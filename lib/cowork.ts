import { SarvamManagedAgents } from "@sarvam/managed-agents";
import { z } from "zod";
import { Problem } from "./api";
import { languageIds, languages } from "./languages";

export const checklistRequest = z
  .object({
    confirmed: z.literal(true),
    language: z.enum(languageIds),
    terms: z
      .array(
        z
          .object({
            topic: z.string().trim().min(1).max(200),
            value: z.string().trim().min(1).max(1000),
          })
          .strict(),
      )
      .min(1)
      .max(16),
  })
  .strict();

export const checklist = z.object({
  tasks: z
    .array(
      z.object({
        action: z.string().trim().min(1).max(400),
        source: z.number().int().min(1).max(16),
      }),
    )
    .min(1)
    .max(16),
});

export function managedAgents() {
  const apiKey = process.env.SARVAM_API_KEY?.trim();
  if (!apiKey) throw new Problem("Sarvam is not configured.", 503);
  return new SarvamManagedAgents({
    apiKey,
    baseURL: "https://chat.sarvamclaw.sarvam.ai",
    maxRetries: 0,
    timeout: 15000,
  });
}

export async function createChecklist({
  terms,
  language,
}: z.infer<typeof checklistRequest>) {
  const agentId = process.env.SARVAM_COWORK_AGENT_ID?.trim();
  if (!agentId)
    throw new Problem("The checklist agent needs configuration.", 503);
  const session = await managedAgents().agents.sessions.create({ agentId });
  try {
    const input = JSON.stringify({
      language: languages[language],
      terms: terms.map((term, i) => ({ source: i + 1, ...term })),
    });
    const status = await session.turns.create({ input }, { maxWaitMs: 45000 });
    if (status.status !== "completed")
      throw new Problem(
        "The checklist could not be completed. Please retry.",
        502,
      );
    const turn = await session.turns.get(status.id);
    const result = checklist.parse(turn.structuredOutput);
    if (result.tasks.some((task) => task.source > terms.length))
      throw new Problem(
        "A checklist item could not be linked to a term. Please retry.",
        502,
      );
    return result;
  } finally {
    await session
      .delete()
      .catch(() => console.warn("Cowork session cleanup failed"));
  }
}
