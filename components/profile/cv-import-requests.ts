import * as z from "zod";
import { readApiFailure, requestJson } from "@/lib/api/request-json";
import type { CvSuggestion } from "@/lib/domain/normalise-cv-suggestion";

const CV_IMPORT_PATH = "/api/cv-imports";
const CONSENT_GIVEN = "true";

const skillsSchema = z.array(z.string());

const suggestionSchema = z.object({
  roles: z.array(
    z.object({
      title: z.string(),
      yearsExperience: z.number().optional(),
    }),
  ),
  skills: skillsSchema,
  experiences: z.array(
    z.object({
      title: z.string(),
      company: z.string().nullable(),
      startMonth: z.string().nullable(),
      endMonth: z.string().nullable(),
      current: z.boolean(),
      description: z.string(),
      skills: skillsSchema,
    }),
  ),
  projects: z.array(
    z.object({
      name: z.string(),
      description: z.string(),
      skills: skillsSchema,
    }),
  ),
});

const importResponseSchema = z.object({
  data: z.object({ suggestion: suggestionSchema }),
});

export const CV_UNREADABLE_MESSAGE =
  "We couldn't read that file. It may be a scanned image or password-protected. Try a different PDF or Word file, or fill the form in yourself.";
const CV_TOO_LARGE_MESSAGE =
  "That file is too big. Choose a PDF or Word file under 5 MB.";
const CV_RATE_LIMITED_MESSAGE =
  "You've read several CVs recently. Try again later, or fill the form in yourself.";
const CV_FAILED_MESSAGE =
  "We couldn't read your CV just now. Try again in a moment, or fill the form in yourself.";

const FAILURE_MESSAGES: Record<string, string> = {
  CV_ENCRYPTED: CV_UNREADABLE_MESSAGE,
  CV_NO_TEXT: CV_UNREADABLE_MESSAGE,
  CV_UNREADABLE: CV_UNREADABLE_MESSAGE,
  UNSUPPORTED_MEDIA_TYPE: CV_UNREADABLE_MESSAGE,
  PAYLOAD_TOO_LARGE: CV_TOO_LARGE_MESSAGE,
  RATE_LIMITED: CV_RATE_LIMITED_MESSAGE,
};

export type CvImportOutcome =
  | { kind: "read"; suggestion: CvSuggestion }
  | { kind: "failed"; message: string };

function failureMessage(json: unknown): string {
  const failure = readApiFailure(json);
  return (failure && FAILURE_MESSAGES[failure.code]) ?? CV_FAILED_MESSAGE;
}

export async function importCv(file: File): Promise<CvImportOutcome> {
  const body = new FormData();
  body.append("file", file);
  body.append("consent", CONSENT_GIVEN);
  const response = await requestJson(CV_IMPORT_PATH, { method: "POST", body });
  if (!response) return { kind: "failed", message: CV_FAILED_MESSAGE };
  if (!response.ok) {
    return { kind: "failed", message: failureMessage(response.json) };
  }
  const parsed = importResponseSchema.safeParse(response.json);
  if (!parsed.success) return { kind: "failed", message: CV_FAILED_MESSAGE };
  return { kind: "read", suggestion: parsed.data.data.suggestion };
}
