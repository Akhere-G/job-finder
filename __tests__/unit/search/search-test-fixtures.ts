import type { Job } from "@/db/job-schema";
import { classifyLocation } from "@/lib/domain/classify-location";

const firstSeenAt = new Date("2026-12-01T09:00:00Z");

export function jobFixture(overrides: Partial<Job> = {}): Job {
  const locationText =
    overrides.locationText === undefined
      ? "London, UK"
      : overrides.locationText;
  const { scope, places } = classifyLocation(locationText ?? "");

  return {
    id: "10000000-0000-4000-8000-000000000001",
    boardId: "20000000-0000-4000-8000-000000000001",
    externalSource: "greenhouse",
    externalId: "123",
    title: "Junior Backend Engineer",
    seniority: "junior",
    employmentType: "unknown",
    locationText,
    locationScope: scope,
    locationPlaces: places,
    jobLocationKeys: [],
    workMode: "hybrid",
    salaryMin: 55000,
    salaryMax: 65000,
    salaryCurrency: "GBP",
    salaryPeriod: "year",
    description: "Build services with TypeScript, Node.js, AWS and PostgreSQL.",
    applyUrl: "https://job-boards.greenhouse.io/example/jobs/123",
    postedAt: null,
    firstSeenAt,
    lastSeenAt: firstSeenAt,
    closedAt: null,
    contentHash: "content-hash",
    contentChangedAt: firstSeenAt,
    embeddingInputHash: "e".repeat(64),
    embedding: null,
    embeddedInputHash: null,
    embeddingModel: null,
    embeddedAt: null,
    createdAt: firstSeenAt,
    updatedAt: firstSeenAt,
    ...overrides,
  };
}
