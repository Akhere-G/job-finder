import * as z from "zod";
import { requestJson } from "@/lib/api/request-json";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
  type ApplicationChange,
} from "@/lib/domain/application-transitions";

const APPLICATIONS_PATH = "/api/applications";

export const SAVED_JOBS_PAGE_SIZE = 20;

const savedApplicationSchema = z.object({
  jobId: z.uuid(),
  status: z.enum(APPLICATION_STATUSES),
  reviewState: z.enum(REVIEW_STATES),
  jobClosed: z.boolean(),
  title: z.string(),
  company: z.object({ id: z.uuid(), name: z.string() }),
});

const savedApplicationsPageSchema = z.object({
  data: z.object({
    applications: z.array(savedApplicationSchema),
    nextCursor: z.string().nullable(),
  }),
});

export type SavedApplication = z.output<typeof savedApplicationSchema>;

export type SavedApplicationsPage = {
  applications: SavedApplication[];
  nextCursor: string | null;
};

export async function saveApplicationChange(
  jobId: string,
  change: ApplicationChange,
): Promise<boolean> {
  const response = await requestJson(`${APPLICATIONS_PATH}/${jobId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(change),
  });
  return response?.ok === true;
}

export async function loadSavedApplications(
  cursor: string,
): Promise<SavedApplicationsPage | null> {
  const query = new URLSearchParams({
    reviewState: "saved",
    limit: String(SAVED_JOBS_PAGE_SIZE),
    cursor,
  });
  const response = await requestJson(`${APPLICATIONS_PATH}?${query}`);
  if (!response?.ok) return null;

  const page = savedApplicationsPageSchema.safeParse(response.json);
  return page.success ? page.data.data : null;
}
