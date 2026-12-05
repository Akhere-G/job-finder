// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  fetchJson,
  MAX_RESPONSE_BYTES,
  RETRY_BASE_DELAY_MS,
} from "@/lib/ats/http";

const BOARD_URL = "https://boards-api.greenhouse.io/v1/boards/acme/jobs";

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("fetchJson", () => {
  it("retries a 503 after the backoff delay and returns the later body", async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ error: "busy" }, 503))
      .mockResolvedValueOnce(jsonResponse({ jobs: [] }));

    const result = fetchJson(BOARD_URL);
    await vi.advanceTimersByTimeAsync(RETRY_BASE_DELAY_MS);

    await expect(result).resolves.toEqual({ jobs: [] });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects a body larger than the size cap without retrying", async () => {
    fetchMock.mockImplementation(async () =>
      jsonResponse("x".repeat(MAX_RESPONSE_BYTES)),
    );

    const result = fetchJson(BOARD_URL);
    const assertion = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(RETRY_BASE_DELAY_MS * 10);

    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
