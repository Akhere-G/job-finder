import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RunHistory } from "@/components/searches/RunHistory";
import { RunResults } from "@/components/searches/RunResults";
import {
  COMPLETED_AT,
  JOB_ID,
  RUN_ID,
  SEARCH_ID,
  runResult,
} from "./saved-search-test-helpers";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const shown = { completedAt: COMPLETED_AT, partialCoverage: false };

afterEach(cleanup);

describe("run results", () => {
  it("shows each result with its reasons, save toggle, application status and Apply link", () => {
    render(
      <RunResults
        results={[
          runResult({
            application: { status: "applied", reviewState: "opened" },
          }),
          runResult({
            rank: 2,
            jobId: "10000000-0000-4000-8000-000000000009",
            title: "Platform Engineer",
            jobClosed: true,
            salary: null,
          }),
        ]}
        resultsRun={shown}
        newestRun={null}
      />,
    );

    expect(screen.getByText(/Top 2 matches/)).toBeTruthy();
    expect(
      screen.getAllByRole("heading", { level: 3 }).map((h) => h.textContent),
    ).toEqual(["Backend Engineer", "Platform Engineer"]);
    expect(screen.getAllByText("Listed location includes London")).toHaveLength(
      2,
    );
    expect(screen.getByText("£52,000–£65,000 per year")).toBeTruthy();
    expect(screen.getByText("Role closed")).toBeTruthy();
    expect(
      screen
        .getByRole("button", {
          name: "Save Backend Engineer at Acme Engineering",
        })
        .getAttribute("aria-pressed"),
    ).toBe("true");
    const status = screen.getByRole("combobox", {
      name: "Application status for Backend Engineer at Acme Engineering",
    });
    expect(status instanceof HTMLSelectElement && status.value).toBe("applied");
    expect(
      screen
        .getAllByRole("link", { name: "Backend Engineer" })[0]
        .getAttribute("href"),
    ).toBe(`/jobs/${JOB_ID}`);
    fireEvent.click(
      screen.getAllByRole("button", { name: /^More actions for / })[0],
    );
    expect(
      screen
        .getByRole("menuitem", { name: /Apply on .*opens in a new tab/ })
        .getAttribute("href"),
    ).toBe("https://job-boards.greenhouse.io/acme/jobs/1");
    expect(
      document.querySelector(`time[datetime="${COMPLETED_AT}"]`),
    ).toBeTruthy();
  });

  it("says nothing matched when a completed run has no results", () => {
    render(<RunResults results={[]} resultsRun={shown} newestRun={null} />);

    expect(
      screen.getByRole("heading", {
        name: "No roles meet all your criteria yet.",
      }),
    ).toBeTruthy();
  });

  it("announces partial coverage", () => {
    render(
      <RunResults
        results={[runResult()]}
        resultsRun={{ ...shown, partialCoverage: true }}
        newestRun={null}
      />,
    );

    expect(
      screen.getByText(/Some employers couldn.t be checked for this run/),
    ).toBeTruthy();
  });

  it("says a search has not run yet", () => {
    render(<RunResults results={[]} resultsRun={null} newestRun={null} />);

    expect(screen.getByText("This search has not run yet.")).toBeTruthy();
  });

  it.each(["pending", "running"] as const)(
    "keeps the earlier results and their date while a %s run is working",
    (status) => {
      render(
        <RunResults
          results={[runResult()]}
          resultsRun={shown}
          newestRun={{ status }}
        />,
      );

      expect(
        screen.getByText(
          "Updating your matches. You can check your previous results while you wait.",
        ),
      ).toBeTruthy();
      expect(screen.getByText("Backend Engineer")).toBeTruthy();
      expect(
        document.querySelector(`time[datetime="${COMPLETED_AT}"]`),
      ).toBeTruthy();
    },
  );

  it("says the first results are being prepared when nothing has completed", () => {
    render(
      <RunResults
        results={[]}
        resultsRun={null}
        newestRun={{ status: "running" }}
      />,
    );

    expect(
      screen.getByText(
        "Your first results are being prepared. Check back in a moment.",
      ),
    ).toBeTruthy();
  });

  it("labels a failed latest run and keeps showing the earlier results", () => {
    render(
      <RunResults
        results={[runResult()]}
        resultsRun={shown}
        newestRun={{ status: "failed" }}
      />,
    );

    expect(screen.getByText(/latest run didn.t finish/i)).toBeTruthy();
    expect(screen.getByText("Backend Engineer")).toBeTruthy();
  });

  it.each([
    ["failed", /didn.t finish, so it has no results/i],
    ["superseded", /replaced by a newer one before it finished/i],
  ] as const)("never shows a %s run as results", (status, notice) => {
    render(
      <RunResults results={[]} resultsRun={null} newestRun={{ status }} />,
    );

    expect(screen.getByText(notice)).toBeTruthy();
    expect(screen.queryByRole("list", { name: "Ranked jobs" })).toBeNull();
    expect(screen.queryByText(/Top \d+ match/)).toBeNull();
  });
});

describe("run history", () => {
  const runs = [
    {
      id: RUN_ID,
      status: "complete" as const,
      requestedAt: COMPLETED_AT,
      resultCount: 1,
      isLatest: true,
    },
    {
      id: "7c1d2e3f-4a5b-4c6d-8e7f-9a0b1c2d3e4f",
      status: "superseded" as const,
      requestedAt: "2026-12-19T10:00:00.000Z",
      resultCount: null,
      isLatest: false,
    },
    {
      id: "8d2e3f4a-5b6c-4d7e-9f8a-0b1c2d3e4f5a",
      status: "failed" as const,
      requestedAt: "2026-12-18T10:00:00.000Z",
      resultCount: null,
      isLatest: false,
    },
  ];

  it("lists past runs with their date, outcome and a link to each stored run", () => {
    render(<RunHistory searchId={SEARCH_ID} runs={runs} />);

    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain("Latest");
    expect(items[0].textContent).toContain("Complete · 1 match");
    expect(items[1].textContent).toContain("Superseded");
    expect(items[2].textContent).toContain("Failed");
    expect(
      screen.getAllByRole("link", { name: /View run/ })[0].getAttribute("href"),
    ).toBe(`/searches/${SEARCH_ID}/runs/${RUN_ID}`);
  });

  it("says when there are no runs yet", () => {
    render(<RunHistory searchId={SEARCH_ID} runs={[]} />);

    expect(screen.getByText("No runs yet.")).toBeTruthy();
  });
});
