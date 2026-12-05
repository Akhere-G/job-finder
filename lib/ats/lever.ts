import * as z from "zod";
import type { EmployerBoard } from "@/db/employer-schema";
import type { BoardSnapshot, JobApi } from "./job-api";
import { fetchJson } from "./http";
import type { NormalisedJob } from "./job-schema";
import { htmlToPlainText } from "./html-to-text";
import { NO_SALARY, toPublishedSalary, type SalaryPeriod } from "./salary";

const LEVER_POSTINGS_URLS = new Map<string, string>([
  ["global", "https://api.lever.co/v0/postings"],
  ["eu", "https://api.eu.lever.co/v0/postings"],
]);

const DESCRIPTION_PART_SEPARATOR = "\n\n";
const DIV_TAG = /<\/?div\b[^>]*>/gi;
const LIST_ITEM_TAG = /<li\b/i;

const leverWorkplaceTypeSchema = z.enum(["onsite", "hybrid", "remote"]);
const leverSalaryIntervalSchema = z.enum([
  "per-year-salary",
  "per-day-wage",
  "per-hour-wage",
]);

const WORK_MODES: Record<
  z.infer<typeof leverWorkplaceTypeSchema>,
  NormalisedJob["workMode"]
> = {
  onsite: "in_office",
  hybrid: "hybrid",
  remote: "remote",
};

const SALARY_PERIODS: Record<
  z.infer<typeof leverSalaryIntervalSchema>,
  SalaryPeriod
> = {
  "per-year-salary": "year",
  "per-day-wage": "day",
  "per-hour-wage": "hour",
};

const UNSPECIFIED_WORK_MODE: NormalisedJob["workMode"] = "unspecified";

function getUrl(baseUrl: string, boardToken: string): string {
  return `${baseUrl}/${encodeURIComponent(boardToken)}?mode=json`;
}

const leverSalaryRangeSchema = z
  .object({
    min: z.unknown(),
    max: z.unknown(),
    currency: z.unknown(),
    interval: leverSalaryIntervalSchema,
  })
  .transform((range) =>
    toPublishedSalary({
      salaryMin: range.min,
      salaryMax: range.max,
      salaryCurrency: range.currency,
      salaryPeriod: SALARY_PERIODS[range.interval],
    }),
  );

const leverPostingSchema = z.object({
  id: z.string(),
  text: z.string(),
  hostedUrl: z.url({ protocol: /^https$/ }),
  categories: z.object({ location: z.string() }).nullable().catch(null),
  createdAt: z
    .number()
    .int()
    .nonnegative()
    .transform((value) => new Date(value))
    .nullable()
    .catch(null),
  workplaceType: leverWorkplaceTypeSchema
    .transform((value) => WORK_MODES[value])
    .catch(UNSPECIFIED_WORK_MODE),
  salaryRange: leverSalaryRangeSchema.catch(NO_SALARY),
  description: z.string().nullable().catch(null),
  lists: z.array(z.object({ text: z.string(), content: z.string() })).catch([]),
  additional: z.string().nullable().catch(null),
});

type LeverPosting = z.infer<typeof leverPostingSchema>;

const leverBoardSchema = z.array(z.unknown());

function listToPlainText(content: string): string {
  if (!LIST_ITEM_TAG.test(content)) {
    return htmlToPlainText(content);
  }
  return htmlToPlainText(`<ul>${content.replace(DIV_TAG, "")}</ul>`);
}

function toDescription(posting: LeverPosting): string | null {
  const parts: string[] = [htmlToPlainText(posting.description ?? "")];
  for (const list of posting.lists) {
    parts.push(list.text, listToPlainText(list.content));
  }
  parts.push(htmlToPlainText(posting.additional ?? ""));

  const nonEmptyParts: string[] = [];
  for (const part of parts) {
    const trimmedPart = part.trim();
    if (trimmedPart !== "") {
      nonEmptyParts.push(trimmedPart);
    }
  }
  return nonEmptyParts.length === 0
    ? null
    : nonEmptyParts.join(DESCRIPTION_PART_SEPARATOR);
}

function toNormalisedJob(posting: LeverPosting): NormalisedJob {
  return {
    applyUrl: posting.hostedUrl,
    description: toDescription(posting),
    externalId: posting.id,
    externalSource: "lever",
    locationPlaces: [],
    locationScope: "unknown",
    locationText: posting.categories?.location ?? null,
    postedAt: posting.createdAt,
    ...posting.salaryRange,
    seniority: "unknown",
    title: posting.text,
    workMode: posting.workplaceType,
  };
}

function toNormalisedJobs(values: unknown[]): BoardSnapshot {
  const jobs: NormalisedJob[] = [];
  let complete = true;
  for (const value of values) {
    const result = leverPostingSchema.safeParse(value);
    if (!result.success) {
      complete = false;
      continue;
    }
    jobs.push(toNormalisedJob(result.data));
  }
  return { complete, jobs };
}

export class LeverAdapter implements JobApi {
  async fetchBoard(board: EmployerBoard): Promise<BoardSnapshot> {
    const baseUrl = LEVER_POSTINGS_URLS.get(board.region);
    if (baseUrl === undefined) {
      throw new Error(`Lever does not support the ${board.region} region`);
    }

    const body = await fetchJson(getUrl(baseUrl, board.boardToken));
    const parsedBody = leverBoardSchema.safeParse(body);
    if (!parsedBody.success) {
      return { complete: false, jobs: [] };
    }

    return toNormalisedJobs(parsedBody.data);
  }
}
