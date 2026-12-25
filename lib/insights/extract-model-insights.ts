import type { JobInsights } from "@/lib/domain/job-insights";
import { normaliseModelInsights } from "@/lib/domain/normalise-model-insights";
import type { InsightModelClient } from "./bedrock-insight-client";
import { InsightModelError } from "./insight-model-error";
import { insightModelSchema } from "./insight-model-schema";
import { INSIGHT_SYSTEM_PROMPT, toJobPromptText } from "./insight-prompt";

export async function extractModelInsights(
  client: InsightModelClient,
  description: string,
): Promise<JobInsights> {
  const input = await client.submit({
    system: INSIGHT_SYSTEM_PROMPT,
    user: toJobPromptText(description),
  });
  const parsed = insightModelSchema.safeParse(input);
  if (!parsed.success) throw new InsightModelError("invalid_output");
  return normaliseModelInsights(parsed.data);
}
