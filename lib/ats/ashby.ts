import * as z from "zod";
import type { EmployerBoard } from "@/db/employer-schema";
import type { BoardSnapshot, JobApi } from "./job-api";
import { fetchJson } from "./http";
import type { NormalisedJob } from "./job-schema";
import { htmlToPlainText } from "./html-to-text";
import {
  NO_SALARY,
  toPublishedSalary,
  type Salary,
  type SalaryPeriod,
} from "./salary";

const SUPPORTED_REGION = "global";

const ASHBY_JOB_BOARD_URL = "https://api.ashbyhq.com/posting-api/job-board";

const ashbyWorkplaceTypeSchema = z.enum(["OnSite", "Hybrid", "Remote"]);
const ashbySalaryIntervalSchema = z.enum(["1 YEAR", "1 DAY", "1 HOUR"]);

const WORK_MODES: Record<
  z.infer<typeof ashbyWorkplaceTypeSchema>,
  NormalisedJob["workMode"]
> = {
  OnSite: "in_office",
  Hybrid: "hybrid",
  Remote: "remote",
};

const SALARY_PERIODS: Record<
  z.infer<typeof ashbySalaryIntervalSchema>,
  SalaryPeriod
> = {
  "1 YEAR": "year",
  "1 DAY": "day",
  "1 HOUR": "hour",
};

const UNSPECIFIED_WORK_MODE: NormalisedJob["workMode"] = "unspecified";

function getUrl(boardToken: string): string {
  return `${ASHBY_JOB_BOARD_URL}/${encodeURIComponent(boardToken)}?includeCompensation=true`;
}

const salaryComponentTypeSchema = z.object({
  compensationType: z.literal("Salary"),
});

const ashbySalaryComponentSchema = z
  .object({
    minValue: z.unknown(),
    maxValue: z.unknown(),
    currencyCode: z.unknown(),
    interval: ashbySalaryIntervalSchema,
  })
  .transform((component) =>
    toPublishedSalary({
      salaryMin: component.minValue,
      salaryMax: component.maxValue,
      salaryCurrency: component.currencyCode,
      salaryPeriod: SALARY_PERIODS[component.interval],
    }),
  );

const unlistedJobSchema = z.object({ isListed: z.literal(false) });

const ashbyJobSchema = z.object({
  id: z.string(),
  title: z.string(),
  jobUrl: z.url({ protocol: /^https$/ }),
  location: z.string().nullable().catch(null),
  publishedAt: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .nullable()
    .catch(null),
  workplaceType: ashbyWorkplaceTypeSchema
    .transform((value) => WORK_MODES[value])
    .catch(UNSPECIFIED_WORK_MODE),
  descriptionHtml: z.string().nullable().catch(null),
  compensation: z
    .object({ summaryComponents: z.array(z.unknown()) })
    .nullable()
    .catch(null),
});

type AshbyJob = z.infer<typeof ashbyJobSchema>;

const ashbyBoardSchema = z.object({
  jobs: z.array(z.unknown()),
});

function toSalary(summaryComponents: unknown[]): Salary {
  const salaryComponents: unknown[] = [];
  for (const component of summaryComponents) {
    if (salaryComponentTypeSchema.safeParse(component).success) {
      salaryComponents.push(component);
    }
  }
  if (salaryComponents.length !== 1) {
    return NO_SALARY;
  }
  const result = ashbySalaryComponentSchema.safeParse(salaryComponents[0]);
  return result.success ? result.data : NO_SALARY;
}

function toDescription(descriptionHtml: string | null): string | null {
  if (!descriptionHtml) {
    return null;
  }
  const description = htmlToPlainText(descriptionHtml).trim();
  return description === "" ? null : description;
}

function toNormalisedJob(job: AshbyJob): NormalisedJob {
  return {
    applyUrl: job.jobUrl,
    description: toDescription(job.descriptionHtml),
    externalId: job.id,
    externalSource: "ashby",
    locationPlaces: [],
    locationScope: "unknown",
    locationText: job.location,
    postedAt: job.publishedAt,
    ...toSalary(job.compensation?.summaryComponents ?? []),
    seniority: "unknown",
    title: job.title,
    workMode: job.workplaceType,
  };
}

function toNormalisedJobs(values: unknown[]): BoardSnapshot {
  const jobs: NormalisedJob[] = [];
  let complete = true;
  for (const value of values) {
    if (unlistedJobSchema.safeParse(value).success) {
      continue;
    }
    const result = ashbyJobSchema.safeParse(value);
    if (!result.success) {
      complete = false;
      continue;
    }
    jobs.push(toNormalisedJob(result.data));
  }
  return { complete, jobs };
}

export class AshbyAdapter implements JobApi {
  async fetchBoard(board: EmployerBoard): Promise<BoardSnapshot> {
    if (board.region !== SUPPORTED_REGION) {
      throw new Error(
        `Ashby supports only the ${SUPPORTED_REGION} region, got ${board.region}`,
      );
    }

    const body = await fetchJson(getUrl(board.boardToken));
    const parsedBody = ashbyBoardSchema.safeParse(body);
    if (!parsedBody.success) {
      return { complete: false, jobs: [] };
    }

    return toNormalisedJobs(parsedBody.data.jobs);
  }
}
