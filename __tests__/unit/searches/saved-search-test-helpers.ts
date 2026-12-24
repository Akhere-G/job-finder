import { vi } from "vitest";
import type { RunResult } from "@/lib/searches/run-results";

export const SEARCH_ID = "0d9f6b1e-7c3a-4e55-9a0b-2f1c8d4e6a77";
export const SEARCH_NAME = "Backend Engineer in London";
export const RUN_ID = "5b2c8e90-1d4f-4a36-8c7e-9e3a6f0d1b22";
export const JOB_ID = "10000000-0000-4000-8000-000000000001";
export const COMPANY_ID = "10000000-0000-4000-8000-000000000002";
export const COMPLETED_AT = "2026-12-20T10:30:00.000Z";

export const push = vi.fn();
export const refresh = vi.fn();

export const fetchMock = vi.fn<typeof fetch>();

export function stubFetch() {
  push.mockClear();
  refresh.mockClear();
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
}

export function apiData(data: object, status = 200) {
  return Response.json({ data, meta: { requestId: "request-1" } }, { status });
}

export function apiFailure(status: number, code: string, details?: object[]) {
  return Response.json(
    {
      error: { code, message: "Failed.", details },
      meta: { requestId: "request-2" },
    },
    { status },
  );
}

export function sentRequests() {
  return fetchMock.mock.calls.map(([input, init]) => ({
    path: String(input),
    method: init?.method ?? "GET",
    headers: new Headers(init?.headers),
    body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
  }));
}

export function runResult(overrides: Partial<RunResult> = {}): RunResult {
  return {
    rank: 1,
    jobId: JOB_ID,
    title: "Backend Engineer",
    company: { id: COMPANY_ID, name: "Acme Engineering" },
    location: "London, UK",
    workMode: "hybrid",
    salary: { min: 52000, max: 65000, currency: "GBP", period: "year" },
    fitSummary: "Title matches Backend Engineer",
    reasons: [
      "Title matches Backend Engineer",
      "Listed location includes London",
    ],
    missingInformation: ["Job seniority unknown"],
    jobClosed: false,
    applyUrl: "https://job-boards.greenhouse.io/acme/jobs/1",
    lastCheckedAt: new Date(COMPLETED_AT),
    application: null,
    ...overrides,
  };
}
