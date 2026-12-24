import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountSavedJobs } from "@/app/saved/account-saved-jobs";
import {
  COMPANY_ID,
  EMPLOYER,
  JOB_ID,
  TITLE,
  apiFailure,
  applicationSaved,
  fetchMock,
  requestedPaths,
  sentBodies,
  stubFetch,
} from "./application-test-helpers";

const SECOND_JOB_ID = "10000000-0000-4000-8000-000000000003";
const THIRD_JOB_ID = "10000000-0000-4000-8000-000000000004";

function savedItem(jobId: string, title: string, jobClosed = false) {
  return {
    jobId,
    status: "not_applied",
    reviewState: "saved",
    appliedAt: null,
    statusChangedAt: "2026-12-20T10:00:00.000Z",
    createdAt: "2026-12-20T10:00:00.000Z",
    updatedAt: "2026-12-21T10:00:00.000Z",
    jobClosed,
    title,
    company: { id: COMPANY_ID, name: EMPLOYER },
  } as const;
}

function listPage(items: ReturnType<typeof savedItem>[], nextCursor = null) {
  return Response.json({
    data: { applications: items, nextCursor },
    meta: { requestId: "request-3" },
  });
}

function remove(title: string) {
  fireEvent.click(
    screen.getByRole("button", { name: `Remove ${title} at ${EMPLOYER}` }),
  );
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("saved jobs in the account", () => {
  it("groups closed roles after the open ones and lets each row set a status", () => {
    render(
      <AccountSavedJobs
        initial={{
          applications: [
            savedItem(JOB_ID, TITLE, true),
            savedItem(SECOND_JOB_ID, "Platform Engineer"),
          ],
          nextCursor: null,
        }}
      />,
    );

    const closed = screen.getByRole("region", { name: "Closed roles (1)" });
    expect(within(closed).getByRole("link", { name: TITLE })).toBeTruthy();
    expect(
      screen.getByRole("combobox", {
        name: `Application status for Platform Engineer at ${EMPLOYER}`,
      }),
    ).toBeTruthy();
  });

  it("lists the saved jobs and labels a closed role", () => {
    render(
      <AccountSavedJobs
        initial={{
          applications: [
            savedItem(JOB_ID, TITLE),
            savedItem(SECOND_JOB_ID, "Platform Engineer", true),
          ],
          nextCursor: null,
        }}
      />,
    );

    const list = screen.getByRole("list", { name: "Saved jobs" });
    expect(list.textContent).toContain(TITLE);
    expect(list.textContent).toContain("Platform Engineer");
    expect(screen.getAllByText("Role closed").length).toBe(1);
    expect(screen.getByRole("link", { name: TITLE }).getAttribute("href")).toBe(
      `/jobs/${JOB_ID}`,
    );
  });

  it("shows the empty state when nothing is saved", () => {
    render(
      <AccountSavedJobs initial={{ applications: [], nextCursor: null }} />,
    );

    expect(screen.getByText("No saved jobs yet.")).toBeTruthy();
    expect(
      screen.getByRole("link", { name: "Search jobs" }).getAttribute("href"),
    ).toBe("/search");
  });

  it("removes a job by setting its review state to opened, then restores it with undo", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    render(
      <AccountSavedJobs
        initial={{
          applications: [
            savedItem(JOB_ID, TITLE),
            savedItem(SECOND_JOB_ID, "Platform Engineer"),
          ],
          nextCursor: null,
        }}
      />,
    );

    remove(TITLE);

    expect(screen.queryByRole("link", { name: TITLE })).toBeNull();
    expect(requestedPaths()).toEqual([`/api/applications/${JOB_ID}`]);
    expect(sentBodies()).toEqual([{ reviewState: "opened" }]);
    expect(await screen.findByText(`${TITLE} removed.`)).toBeTruthy();

    fireEvent.click(
      screen.getByRole("button", {
        name: `Undo removing ${TITLE} at ${EMPLOYER}`,
      }),
    );

    expect(await screen.findByRole("link", { name: TITLE })).toBeTruthy();
    expect(sentBodies()).toEqual([
      { reviewState: "opened" },
      { reviewState: "saved" },
    ]);
    const titles = screen.getAllByRole("link").map((link) => link.textContent);
    expect(titles.indexOf(TITLE)).toBeLessThan(
      titles.indexOf("Platform Engineer"),
    );
  });

  it("keeps the job and announces the error when the removal fails", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    render(
      <AccountSavedJobs
        initial={{ applications: [savedItem(JOB_ID, TITLE)], nextCursor: null }}
      />,
    );

    remove(TITLE);

    expect(await screen.findByText(/couldn.t remove/i)).toBeTruthy();
    expect(screen.getByRole("link", { name: TITLE })).toBeTruthy();
  });

  it("loads the next page of saved jobs on request", async () => {
    fetchMock.mockImplementation(async () =>
      listPage([savedItem(THIRD_JOB_ID, "Data Engineer")]),
    );
    render(
      <AccountSavedJobs
        initial={{
          applications: [savedItem(JOB_ID, TITLE)],
          nextCursor: "next-cursor",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(
      await screen.findByRole("link", { name: "Data Engineer" }),
    ).toBeTruthy();
    const url = new URL(requestedPaths()[0], "http://localhost");
    expect(url.pathname).toBe("/api/applications");
    expect(url.searchParams.get("reviewState")).toBe("saved");
    expect(url.searchParams.get("cursor")).toBe("next-cursor");
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Show more" })).toBeNull(),
    );
  });

  it("announces an error when the next page cannot be loaded", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    render(
      <AccountSavedJobs
        initial={{
          applications: [savedItem(JOB_ID, TITLE)],
          nextCursor: "next-cursor",
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Show more" }));

    expect(
      await screen.findByText(/couldn.t load more saved jobs/i),
    ).toBeTruthy();
    expect(
      screen
        .getByRole("button", { name: "Show more" })
        .hasAttribute("disabled"),
    ).toBe(false);
  });
});
