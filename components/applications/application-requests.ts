import * as z from "zod";
import { MAX_IMPORT_JOB_IDS } from "@/lib/applications/application-input";
import { requestJson } from "@/lib/api/request-json";
import {
  trackerQuery,
  type TrackerFilter,
} from "@/lib/applications/tracker-filter";
import {
  APPLICATION_STATUSES,
  REVIEW_STATES,
  type ApplicationChange,
} from "@/lib/domain/application-transitions";

const APPLICATIONS_PATH = "/api/applications";

export const SAVED_JOBS_PAGE_SIZE = 20;
export const TRACKED_JOBS_PAGE_SIZE = 20;

const salarySchema = z.object({
  min: z.number(),
  max: z.number(),
  currency: z.string(),
  period: z.enum(["year", "day", "hour"]),
});

const savedApplicationSchema = z.object({
  jobId: z.uuid(),
  status: z.enum(APPLICATION_STATUSES).nullable(),
  reviewState: z.enum(REVIEW_STATES),
  jobClosed: z.boolean(),
  title: z.string(),
  company: z.object({ id: z.uuid(), name: z.string() }),
  location: z.string().nullable(),
  salary: salarySchema.nullable(),
  applyUrl: z.url({ protocol: /^https$/ }).nullable(),
  lastCheckedAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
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

async function loadApplicationsPage(
  query: URLSearchParams,
): Promise<SavedApplicationsPage | null> {
  const response = await requestJson(`${APPLICATIONS_PATH}?${query}`);
  if (!response?.ok) return null;

  const page = savedApplicationsPageSchema.safeParse(response.json);
  return page.success ? page.data.data : null;
}

export function loadSavedApplications(
  cursor: string,
): Promise<SavedApplicationsPage | null> {
  return loadApplicationsPage(
    new URLSearchParams({
      status: "saved",
      limit: String(SAVED_JOBS_PAGE_SIZE),
      cursor,
    }),
  );
}

export function loadTrackedApplications(
  filter: TrackerFilter | undefined,
  cursor: string,
): Promise<SavedApplicationsPage | null> {
  const query = new URLSearchParams({
    limit: String(TRACKED_JOBS_PAGE_SIZE),
    cursor,
  });
  const { tracked, status, reviewState } = trackerQuery(filter);
  if (tracked) query.set("tracked", "true");
  if (status) query.set("status", status);
  if (reviewState) query.set("reviewState", reviewState);
  return loadApplicationsPage(query);
}

const importResultSchema = z.object({
  data: z.object({
    imported: z.number(),
    alreadySaved: z.number(),
    ignored: z.number(),
  }),
});

export type ImportResult = z.output<typeof importResultSchema>["data"];

async function importBatch(jobIds: string[]): Promise<ImportResult | null> {
  const response = await requestJson("/api/imports/saved-jobs", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jobIds }),
  });
  if (!response?.ok) return null;

  const result = importResultSchema.safeParse(response.json);
  return result.success ? result.data.data : null;
}

export async function importSavedJobs(
  jobIds: string[],
): Promise<ImportResult | null> {
  const total: ImportResult = { imported: 0, alreadySaved: 0, ignored: 0 };
  for (let start = 0; start < jobIds.length; start += MAX_IMPORT_JOB_IDS) {
    const result = await importBatch(
      jobIds.slice(start, start + MAX_IMPORT_JOB_IDS),
    );
    if (!result) return null;
    total.imported += result.imported;
    total.alreadySaved += result.alreadySaved;
    total.ignored += result.ignored;
  }
  return total;
}
