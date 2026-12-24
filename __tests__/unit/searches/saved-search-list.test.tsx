import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  SavedSearchList,
  type ListedSearch,
} from "@/components/searches/SavedSearchList";
import { searchCriteriaSchema } from "@/lib/search/criteria";
import {
  COMPLETED_AT,
  SEARCH_ID,
  SEARCH_NAME,
} from "./saved-search-test-helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const criteria = searchCriteriaSchema.parse({
  roles: [{ title: "Backend Engineer" }],
  location: "london",
  workMode: "hybrid",
});

function listed(overrides: Partial<ListedSearch> = {}): ListedSearch {
  return {
    id: SEARCH_ID,
    name: SEARCH_NAME,
    status: "active",
    alertsEnabled: false,
    criteria,
    latestRun: {
      status: "complete",
      completedAt: COMPLETED_AT,
      resultCount: 12,
      partialCoverage: false,
    },
    ...overrides,
  };
}

afterEach(cleanup);

describe("saved search list", () => {
  it("shows each search's name, criteria, status, digest, last run and match count", () => {
    render(<SavedSearchList searches={[listed({ alertsEnabled: true })]} />);

    const card = screen.getByRole("listitem");
    expect(
      within(card)
        .getByRole("link", { name: SEARCH_NAME })
        .getAttribute("href"),
    ).toBe(`/searches/${SEARCH_ID}`);
    expect(card.textContent).toContain("Backend Engineer");
    expect(card.textContent).toContain("Hybrid");
    expect(card.textContent).toContain("Active");
    expect(card.textContent).toContain("Email digest on");
    expect(card.textContent).toContain("Top 12 matches");
    expect(card.querySelector(`time[datetime="${COMPLETED_AT}"]`)).toBeTruthy();
    expect(within(card).getByRole("button", { name: /Run now/ })).toBeTruthy();
    expect(
      within(card)
        .getByRole("link", { name: `Open ${SEARCH_NAME}` })
        .getAttribute("href"),
    ).toBe(`/searches/${SEARCH_ID}`);
  });

  it("says when a search has not run yet and labels paused searches", () => {
    render(
      <SavedSearchList
        searches={[listed({ status: "paused", latestRun: null })]}
      />,
    );

    const card = screen.getByRole("listitem");
    expect(card.textContent).toContain("Paused");
    expect(card.textContent).toContain("Not run yet");
  });

  it("points out partial coverage on the last run", () => {
    render(
      <SavedSearchList
        searches={[
          listed({
            latestRun: {
              status: "complete",
              completedAt: COMPLETED_AT,
              resultCount: 3,
              partialCoverage: true,
            },
          }),
        ]}
      />,
    );

    expect(screen.getByText(/Some employers couldn.t be checked/)).toBeTruthy();
  });

  it("keeps archived searches in a collapsed section", () => {
    render(
      <SavedSearchList
        searches={[
          listed(),
          listed({
            id: "9a1b2c3d-4e5f-4a6b-8c7d-0e1f2a3b4c5d",
            name: "Old search",
            status: "archived",
          }),
        ]}
      />,
    );

    const section = screen.getByText("Archived (1)").closest("details");
    expect(section?.hasAttribute("open")).toBe(false);
    expect(
      within(section as HTMLElement).getByRole("link", { name: "Old search" }),
    ).toBeTruthy();
    expect(screen.getAllByRole("link", { name: SEARCH_NAME })).toHaveLength(1);
  });

  it("shows an empty state that leads to creating a search", () => {
    render(<SavedSearchList searches={[]} />);

    expect(screen.getByText("No saved searches yet.")).toBeTruthy();
    expect(
      screen
        .getByRole("link", { name: "Create a search" })
        .getAttribute("href"),
    ).toBe("/searches/new");
  });
});
