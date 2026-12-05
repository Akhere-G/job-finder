import { convert, type HtmlToTextOptions } from "html-to-text";
import * as z from "zod";
import type { EmployerBoard } from "@/db/employer-schema";
import type { BoardSnapshot, JobApi } from "./job-api";
import { fetchJson } from "./http";
import type { NormalisedJob } from "./job-schema";
import { htmlToPlainText } from "./html-to-text";

const SUPPORTED_REGION = "global";

const ENTITY_DECODE_OPTIONS: HtmlToTextOptions = {
  wordwrap: false,
  preserveNewlines: true,
};

const GREENHOUSE_BOARDS_URL = "https://boards-api.greenhouse.io/v1/boards";

function getUrl(boardToken: string): string {
  return `${GREENHOUSE_BOARDS_URL}/${encodeURIComponent(boardToken)}/jobs?content=true`;
}

const greenhouseJobSchema = z.object({
  id: z.number(),
  title: z.string(),
  absolute_url: z.url({ protocol: /^https$/ }),
  location: z.object({ name: z.string() }).nullable().catch(null),
  first_published: z.iso
    .datetime({ offset: true })
    .transform((value) => new Date(value))
    .nullable()
    .catch(null),
  content: z.string().nullable().catch(null),
});

type GreenhouseJob = z.infer<typeof greenhouseJobSchema>;

const greenhouseBoardSchema = z.object({
  jobs: z.array(z.unknown()),
  meta: z.object({ total: z.number() }).optional(),
});

function decodeEscapedHtml(escapedHtml: string): string {
  return convert(escapedHtml, ENTITY_DECODE_OPTIONS);
}

function toDescription(content: string | null): string | null {
  if (!content) {
    return null;
  }
  const description = htmlToPlainText(decodeEscapedHtml(content));
  return description.trim() === "" ? null : description;
}

function toNormalisedJob(job: GreenhouseJob): NormalisedJob {
  return {
    applyUrl: job.absolute_url,
    description: toDescription(job.content),
    externalId: String(job.id),
    externalSource: "greenhouse",
    locationPlaces: [],
    locationScope: "unknown",
    locationText: job.location?.name ?? null,
    postedAt: job.first_published,
    salaryCurrency: null,
    salaryMax: null,
    salaryMin: null,
    salaryPeriod: null,
    seniority: "unknown",
    title: job.title,
    workMode: "unspecified",
  };
}

function toNormalisedJobs(values: unknown[]): BoardSnapshot {
  const jobs: NormalisedJob[] = [];
  let complete = true;
  for (const value of values) {
    const result = greenhouseJobSchema.safeParse(value);
    if (!result.success) {
      complete = false;
      continue;
    }
    jobs.push(toNormalisedJob(result.data));
  }
  return { complete, jobs };
}

export class GreenhouseAdapter implements JobApi {
  async fetchBoard(board: EmployerBoard): Promise<BoardSnapshot> {
    if (board.region !== SUPPORTED_REGION) {
      throw new Error(
        `Greenhouse supports only the ${SUPPORTED_REGION} region, got ${board.region}`,
      );
    }

    const body = await fetchJson(getUrl(board.boardToken));
    const parsedBody = greenhouseBoardSchema.safeParse(body);
    if (!parsedBody.success) {
      return { complete: false, jobs: [] };
    }

    const { jobs, meta } = parsedBody.data;
    const snapshot = toNormalisedJobs(jobs);
    const reportedMoreJobs = meta !== undefined && meta.total > jobs.length;

    return {
      complete: snapshot.complete && !reportedMoreJobs,
      jobs: snapshot.jobs,
    };
  }
}
