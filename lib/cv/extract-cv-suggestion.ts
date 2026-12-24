import "server-only";
import {
  normaliseCvSuggestion,
  type CvSuggestion,
} from "@/lib/domain/normalise-cv-suggestion";
import { redactContactDetails } from "@/lib/embeddings/redact-contact-details";
import type { CvModelClient, CvModelUsage } from "./bedrock-cv-client";
import { CvExtractionError } from "./cv-extraction-error";
import { cvExtractionSchema } from "./cv-extraction-schema";
import { CV_SYSTEM_PROMPT, toCvPromptText } from "./cv-prompt";

export type CvExtractionResult = {
  suggestion: CvSuggestion;
  usage: CvModelUsage;
};

export async function extractCvSuggestion(
  text: string,
  knownNames: readonly string[],
  client: CvModelClient,
): Promise<CvExtractionResult> {
  const redacted = redactContactDetails(text, { knownNames });
  const { input, usage } = await client.submit({
    system: CV_SYSTEM_PROMPT,
    user: toCvPromptText(redacted),
  });

  const parsed = cvExtractionSchema.safeParse(input);
  if (!parsed.success) throw new CvExtractionError("invalid_output");
  return { suggestion: normaliseCvSuggestion(parsed.data), usage };
}
