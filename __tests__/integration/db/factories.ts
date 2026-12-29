import { createHash } from "node:crypto";
import { composeFactory, defineFactory } from "@praha/drizzle-factory";
import { employerBoards, employers, jobs } from "../../../db/schema";

const schema = { employers, employerBoards, jobs };

const FIXED_TIME = new Date("2026-01-01T00:00:00.000Z");
const UUID_PREFIX = "00000000-0000-4000-8000-";
const UUID_SUFFIX_LENGTH = 12;

function embeddingInputHashFor(sequence: number): string {
  return createHash("sha256").update(`job-${sequence}`).digest("hex");
}

function sequenceUuid(sequence: number): string {
  return `${UUID_PREFIX}${String(sequence).padStart(UUID_SUFFIX_LENGTH, "0")}`;
}

const employersFactory = defineFactory({
  schema,
  table: "employers",
  resolver: ({ sequence }) => ({
    id: sequenceUuid(sequence),
    name: `Employer ${sequence}`,
    websiteUrl: `https://employer-${sequence}.example.com`,
    sector: null,
    sizeBand: "unknown",
    visaSponsorListed: null,
    visaSponsorCheckedOn: null,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }),
});

const employerBoardsFactory = defineFactory({
  schema,
  table: "employerBoards",
  resolver: ({ sequence, use: related }) => ({
    id: sequenceUuid(sequence),
    employerId: () =>
      related(employersFactory)
        .create()
        .then((employer) => employer.id),
    provider: "ashby",
    region: "global",
    boardToken: `board-${sequence}`,
    active: true,
    disabledReason: null,
    lastAttemptAt: null,
    lastSuccessfulFetchAt: null,
    lastFetchStatus: null,
    lastFetchError: null,
    consecutiveFailures: 0,
    fetchLeaseExpiresAt: null,
    fetchLeaseToken: null,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }),
});

const jobsFactory = defineFactory({
  schema,
  table: "jobs",
  resolver: ({ sequence, use: related }) => ({
    id: sequenceUuid(sequence),
    boardId: () =>
      related(employerBoardsFactory)
        .create()
        .then((board) => board.id),
    externalSource: "ashby",
    externalId: `job-${sequence}`,
    title: `Job ${sequence}`,
    seniority: "unknown",
    locationText: null,
    locationScope: "unknown",
    locationPlaces: [],
    jobLocationKeys: [],
    workMode: "unspecified",
    employmentType: "unknown",
    salaryMin: null,
    salaryMax: null,
    salaryCurrency: null,
    salaryPeriod: null,
    description: null,
    applyUrl: `https://jobs.ashbyhq.com/employer/job-${sequence}`,
    postedAt: null,
    firstSeenAt: FIXED_TIME,
    lastSeenAt: FIXED_TIME,
    closedAt: null,
    contentHash: `content-hash-${sequence}`,
    contentChangedAt: FIXED_TIME,
    embeddingInputHash: embeddingInputHashFor(sequence),
    embedding: null,
    embeddedInputHash: null,
    embeddingModel: null,
    embeddedAt: null,
    createdAt: FIXED_TIME,
    updatedAt: FIXED_TIME,
  }),
});

export const testFactories = composeFactory({
  employers: employersFactory,
  employerBoards: employerBoardsFactory,
  jobs: jobsFactory,
});
