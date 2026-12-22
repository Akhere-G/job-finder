import { vi } from "vitest";

export const JOB_ID = "10000000-0000-4000-8000-000000000001";
export const COMPANY_ID = "10000000-0000-4000-8000-000000000002";
export const TITLE = "Backend Engineer";
export const EMPLOYER = "Acme Engineering";

export const fetchMock = vi.fn<typeof fetch>();

export function stubFetch() {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
}

export function applicationSaved(body: object = {}, status = 200) {
  return Response.json(
    { data: { application: body }, meta: { requestId: "request-1" } },
    { status },
  );
}

export function apiFailure(status = 503, code = "DATABASE_UNAVAILABLE") {
  return Response.json(
    { error: { code, message: "Failed." }, meta: { requestId: "request-2" } },
    { status },
  );
}

export function requestedPaths() {
  return fetchMock.mock.calls.map(([input]) => String(input));
}

export function sentBodies() {
  return fetchMock.mock.calls.map(([, init]) =>
    typeof init?.body === "string" ? JSON.parse(init.body) : null,
  );
}

export function sentMethods() {
  return fetchMock.mock.calls.map(([, init]) => init?.method ?? "GET");
}
