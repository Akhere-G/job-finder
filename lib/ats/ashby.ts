import * as z from "zod";
import {
  optionalIsoDate,
  optionalText,
  parseBoardJobs,
  toLocationHints,
} from "./adapter-utils";
import type { BoardReference, BoardSnapshot, JobApi } from "./job-api";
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

const ashbyAddressSchema = z
  .object({
    postalAddress: z
      .object({ addressCountry: optionalText })
      .nullable()
      .catch(null),
  })
  .nullable()
  .catch(null);

const NO_SECONDARY_LOCATION = { location: null, address: null };

const ashbySecondaryLocationSchema = z
  .object({ location: optionalText, address: ashbyAddressSchema })
  .catch(NO_SECONDARY_LOCATION);

const unlistedJobSchema = z.object({ isListed: z.literal(false) });

const ashbyJobSchema = z.object({
  id: z.string(),
  title: z.string(),
  jobUrl: z.url({ protocol: /^https$/ }),
  location: z.string().nullable().catch(null),
  publishedAt: optionalIsoDate,
  workplaceType: ashbyWorkplaceTypeSchema
    .transform((value) => WORK_MODES[value])
    .catch(UNSPECIFIED_WORK_MODE),
  descriptionHtml: z.string().nullable().catch(null),
  address: ashbyAddressSchema,
  secondaryLocations: z.array(ashbySecondaryLocationSchema).catch([]),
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

type AshbyAddress = z.infer<typeof ashbyAddressSchema>;

function countryOf(address: AshbyAddress): string | null {
  return address?.postalAddress?.addressCountry ?? null;
}

function ashbyLocationHints(job: AshbyJob): string[] {
  return toLocationHints([
    countryOf(job.address),
    ...job.secondaryLocations.flatMap(({ location, address }) => [
      location,
      countryOf(address),
    ]),
  ]);
}

function toNormalisedJob(job: AshbyJob): NormalisedJob {
  return {
    applyUrl: job.jobUrl,
    description: htmlToPlainText(job.descriptionHtml ?? "").trim() || null,
    externalId: job.id,
    externalSource: "ashby",
    locationHints: ashbyLocationHints(job),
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

export class AshbyAdapter implements JobApi {
  async fetchBoard(board: BoardReference): Promise<BoardSnapshot> {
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

    const listedJobs = parsedBody.data.jobs.filter(
      (job) => !unlistedJobSchema.safeParse(job).success,
    );
    return parseBoardJobs(listedJobs, ashbyJobSchema, toNormalisedJob);
  }
}
