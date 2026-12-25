import * as z from "zod";
import { readApiFailure, requestJson } from "@/lib/api/request-json";
import { UK_LOCATION_KEYS } from "@/lib/domain/uk-locations";

const CV_IMPORT_PATH = "/api/cv-imports";
const SECONDS_PER_MINUTE = 60;

const suggestionSchema = z.object({
  data: z.object({
    suggestion: z.object({
      roles: z.array(
        z.object({
          title: z.string(),
          yearsExperience: z.number().int().optional(),
        }),
      ),
      skills: z.array(z.string()),
      location: z.enum(UK_LOCATION_KEYS).optional(),
      workMode: z.enum(["remote", "hybrid", "in-office"]).optional(),
      truncated: z.boolean(),
    }),
  }),
});

export type CvSuggestionResult = z.output<
  typeof suggestionSchema
>["data"]["suggestion"];

export type CvReadOutcome =
  | { kind: "suggested"; suggestion: CvSuggestionResult }
  | { kind: "failed"; message: string };

const TRY_LATER =
  "We couldn’t read your CV right now. Try again in a few minutes.";

const FAILURE_MESSAGES: Record<string, string> = {
  CV_NO_TEXT:
    "Your CV looks like a scan. Upload a version with selectable text.",
  CV_ENCRYPTED: "Remove the password from your CV and try again.",
  UNSUPPORTED_MEDIA_TYPE: "Upload a PDF or Word (.docx) file.",
  CV_UNREADABLE:
    "We couldn’t read that file. Try saving it again as a PDF or .docx.",
  PAYLOAD_TOO_LARGE: "Your CV is larger than 5 MB. Upload a smaller file.",
  CV_EXTRACTION_UNAVAILABLE: TRY_LATER,
  CV_EXTRACTION_FAILED: TRY_LATER,
};

function waitMessage(retryAfter: string | null): string {
  const seconds = Number(retryAfter);
  if (!Number.isFinite(seconds) || seconds <= 0) {
    return "You’ve read several CVs recently. Try again later.";
  }
  const minutes = Math.max(1, Math.ceil(seconds / SECONDS_PER_MINUTE));
  return `You’ve read several CVs recently. Try again in ${minutes} ${minutes === 1 ? "minute" : "minutes"}.`;
}

export async function readCv(file: File): Promise<CvReadOutcome> {
  const body = new FormData();
  body.set("file", file);
  body.set("consent", "true");
  const response = await requestJson(CV_IMPORT_PATH, { method: "POST", body });
  if (!response) return { kind: "failed", message: TRY_LATER };

  const read = suggestionSchema.safeParse(response.json);
  if (response.ok && read.success) {
    return { kind: "suggested", suggestion: read.data.data.suggestion };
  }
  const code = readApiFailure(response.json)?.code ?? "";
  if (code === "RATE_LIMITED") {
    return {
      kind: "failed",
      message: waitMessage(response.headers.get("Retry-After")),
    };
  }
  return { kind: "failed", message: FAILURE_MESSAGES[code] ?? TRY_LATER };
}
