import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveSearchLink } from "@/components/searches/SaveSearchLink";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  SEARCH_ID,
  apiData,
  apiFailure,
  fetchMock,
  push,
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

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "hybrid",
});

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Save this search", () => {
  it("sends a guest to sign in and back to a new search that keeps the criteria", () => {
    render(<SaveSearchLink criteria={criteria} signedIn={false} />);

    const href = screen
      .getByRole("link", { name: "Save this search" })
      .getAttribute("href");
    const url = new URL(href ?? "", "http://localhost");
    expect(url.pathname).toBe("/sign-in");
    const next = new URL(
      url.searchParams.get("next") ?? "",
      "http://localhost",
    );
    expect(next.pathname).toBe("/searches/new");
    expect(next.searchParams.getAll("roles")).toEqual(["Backend Engineer"]);
    expect(next.searchParams.get("location")).toBe("london");
    expect(next.searchParams.get("workMode")).toBe("hybrid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("creates the search for a signed-in person and opens it", async () => {
    fetchMock.mockResolvedValue(
      apiData({ savedSearch: { id: SEARCH_ID }, searchRun: null }, 201),
    );
    render(<SaveSearchLink criteria={criteria} signedIn />);

    fireEvent.click(screen.getByRole("button", { name: "Save this search" }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(`/searches/${SEARCH_ID}`),
    );
    const [request] = sentRequests();
    expect(request).toMatchObject({
      path: "/api/saved-searches",
      method: "POST",
      body: {
        criteria: {
          roles: [{ title: "Backend Engineer" }],
          location: "london",
        },
      },
    });
    expect(request.headers.get("Idempotency-Key")).toBeTruthy();
  });

  it("announces the error and lets the person try again", async () => {
    fetchMock.mockResolvedValue(apiFailure(503, "DATABASE_UNAVAILABLE"));
    render(<SaveSearchLink criteria={criteria} signedIn />);

    fireEvent.click(screen.getByRole("button", { name: "Save this search" }));

    expect(await screen.findByText(/couldn.t save this search/i)).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Save this search" })
        .hasAttribute("disabled"),
    ).toBe(false);
    expect(push).not.toHaveBeenCalled();
  });
});
