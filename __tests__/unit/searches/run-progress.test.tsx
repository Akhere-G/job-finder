import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RunProgress } from "@/components/searches/RunProgress";
import {
  RUN_ID,
  SEARCH_ID,
  apiData,
  fetchMock,
  refresh,
  sentRequests,
  stubFetch,
} from "./saved-search-test-helpers";

vi.mock("next/navigation", async () => {
  const helpers = await import("./saved-search-test-helpers");
  return {
    useRouter: () => ({
      push: helpers.push,
      refresh: helpers.refresh,
      replace: vi.fn(),
      prefetch: vi.fn(),
    }),
  };
});

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("run progress", () => {
  it("checks the pending run and refreshes the page once it has finished", async () => {
    fetchMock.mockResolvedValue(apiData({ id: RUN_ID, status: "complete" }));

    render(<RunProgress searchId={SEARCH_ID} runId={RUN_ID} />);

    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(sentRequests()[0]).toMatchObject({
      path: `/api/saved-searches/${SEARCH_ID}/runs/${RUN_ID}`,
      method: "GET",
    });
    expect(screen.getByRole("status")).toBeTruthy();
  });
});
