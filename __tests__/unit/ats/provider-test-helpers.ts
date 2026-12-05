import { type Mock } from "vitest";
import { type EmployerBoard } from "@/db/employer-schema";
import { TOTAL_TIMEOUT_MS } from "@/lib/ats/http";
import { type NormalisedJob } from "@/lib/ats/job-schema";

const FIXED_TIMESTAMP = new Date("2026-12-01T00:00:00Z");

export const TIME_TO_EXHAUST_RETRIES_MS = TOTAL_TIMEOUT_MS * 2;

export const NO_SALARY = {
  salaryMin: null,
  salaryMax: null,
  salaryCurrency: null,
  salaryPeriod: null,
};

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

export function buildBoard(
  provider: EmployerBoard["provider"],
  overrides: Partial<EmployerBoard> = {},
): EmployerBoard {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    employerId: "00000000-0000-4000-8000-000000000002",
    provider,
    region: "global",
    boardToken: "example",
    active: true,
    disabledReason: null,
    lastAttemptAt: null,
    lastSuccessfulFetchAt: null,
    lastFetchStatus: null,
    lastFetchError: null,
    consecutiveFailures: 0,
    fetchLeaseExpiresAt: null,
    fetchLeaseToken: null,
    createdAt: FIXED_TIMESTAMP,
    updatedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

export function requestedUrl(fetchMock: Mock<typeof fetch>): string {
  const input = fetchMock.mock.calls[0][0];
  return input instanceof Request ? input.url : String(input);
}

export function abortableNeverResolvingFetch(
  input: RequestInfo | URL,
  init?: RequestInit,
): Promise<Response> {
  const signal = input instanceof Request ? input.signal : init?.signal;
  return new Promise((_resolve, reject) => {
    signal?.addEventListener("abort", () => reject(signal.reason));
  });
}

export function salaryOf(job: NormalisedJob) {
  return {
    salaryMin: job.salaryMin,
    salaryMax: job.salaryMax,
    salaryCurrency: job.salaryCurrency,
    salaryPeriod: job.salaryPeriod,
  };
}
