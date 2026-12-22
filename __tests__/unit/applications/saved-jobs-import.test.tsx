import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SavedJobsImport } from "@/components/applications/SavedJobsImport";
import {
  EMPLOYER,
  JOB_ID,
  TITLE,
  apiFailure,
  fetchMock,
  requestedPaths,
  sentBodies,
  sentMethods,
  stubFetch,
} from "./application-test-helpers";

const SAVED_JOBS_KEY = "buzzscout:saved-jobs:v1";
const DISMISSED_KEY = "buzzscout:saved-jobs-import:dismissed";
const SECOND_JOB_ID = "10000000-0000-4000-8000-000000000003";
const SECOND_TITLE = "Platform Engineer";
const IMPORT_PATH = "/api/imports/saved-jobs";

function saveLocally(...jobs: { jobId: string; title: string }[]) {
  localStorage.setItem(
    SAVED_JOBS_KEY,
    JSON.stringify({
      version: 1,
      jobs: jobs.map((job) => ({
        ...job,
        employerName: EMPLOYER,
        savedAt: "2026-12-20T10:00:00.000Z",
      })),
    }),
  );
}

function imported(imported: number, alreadySaved = 0, ignored = 0) {
  return Response.json({
    data: { imported, alreadySaved, ignored },
    meta: { requestId: "request-7" },
  });
}

function dialog() {
  return screen.getByRole("dialog", { name: "Import your saved jobs" });
}

beforeEach(() => {
  stubFetch();
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("importing browser saves into the account", () => {
  it("shows nothing when this browser has no saved jobs", () => {
    const { container } = render(<SavedJobsImport autoOpen />);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(container.textContent).toBe("");
  });

  it("asks first, listing the saved jobs, and imports nothing until confirmed", async () => {
    saveLocally(
      { jobId: JOB_ID, title: TITLE },
      { jobId: SECOND_JOB_ID, title: SECOND_TITLE },
    );

    render(<SavedJobsImport autoOpen />);

    const open = await screen.findByRole("dialog", {
      name: "Import your saved jobs",
    });
    expect(open.contains(document.activeElement)).toBe(true);
    const items = within(open).getAllByRole("listitem");
    expect(items.map((listItem) => listItem.textContent)).toEqual([
      `${TITLE} at ${EMPLOYER}`,
      `${SECOND_TITLE} at ${EMPLOYER}`,
    ]);
    expect(within(open).getByRole("button", { name: "Import" })).toBeTruthy();
    expect(within(open).getByRole("button", { name: "Not now" })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends the job IDs when confirmed, then clears the local saves and reports the outcome", async () => {
    saveLocally(
      { jobId: JOB_ID, title: TITLE },
      { jobId: SECOND_JOB_ID, title: SECOND_TITLE },
    );
    fetchMock.mockResolvedValue(imported(1, 1));
    render(<SavedJobsImport autoOpen />);
    await screen.findByRole("dialog");

    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(requestedPaths()).toEqual([IMPORT_PATH]);
    expect(sentMethods()).toEqual(["POST"]);
    expect(sentBodies()).toEqual([{ jobIds: [JOB_ID, SECOND_JOB_ID] }]);
    expect(localStorage.getItem(SAVED_JOBS_KEY)).toBeNull();
    const status = screen.getByRole("status");
    expect(status.textContent).toMatch(/Imported 1 saved job\./);
    expect(status.textContent).toMatch(/1 .*already/);
  });

  it("keeps the local saves and the dialog, and announces the error, when the import fails", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    fetchMock.mockResolvedValue(apiFailure());
    render(<SavedJobsImport autoOpen />);
    await screen.findByRole("dialog");

    fireEvent.click(screen.getByRole("button", { name: "Import" }));

    expect(
      await within(dialog()).findByText(
        "Couldn’t import your saved jobs. Try again.",
      ),
    ).toBeTruthy();
    expect(localStorage.getItem(SAVED_JOBS_KEY)).not.toBeNull();
    expect(
      (screen.getByRole("button", { name: "Import" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false);
  });

  it("keeps the saves and sends nothing on Not now", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    render(<SavedJobsImport autoOpen />);
    await screen.findByRole("dialog");

    fireEvent.click(screen.getByRole("button", { name: "Not now" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem(SAVED_JOBS_KEY)).not.toBeNull();
  });

  it("closes on Escape in the same way as Not now", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    render(<SavedJobsImport autoOpen />);
    await screen.findByRole("dialog");

    fireEvent.keyDown(dialog(), { key: "Escape" });

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(localStorage.getItem(SAVED_JOBS_KEY)).not.toBeNull();
  });

  it("does not open by itself again in the same browser session after Not now", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    const first = render(<SavedJobsImport autoOpen />);
    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));
    expect(sessionStorage.getItem(DISMISSED_KEY)).not.toBeNull();
    first.unmount();

    render(<SavedJobsImport autoOpen />);

    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("offers the import from the page instead of opening by itself, and returns focus to its button", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    render(<SavedJobsImport autoOpen={false} />);

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByText("You have 1 saved job in this browser."),
    ).toBeTruthy();
    const offer = screen.getByRole("button", { name: "Import saved jobs" });
    offer.focus();
    fireEvent.click(offer);

    await screen.findByRole("dialog");
    fireEvent.click(screen.getByRole("button", { name: "Not now" }));

    expect(screen.queryByRole("dialog")).toBeNull();
    await waitFor(() => expect(document.activeElement).toBe(offer));
    expect(screen.getByRole("button", { name: "Import saved jobs" })).toBe(
      offer,
    );
  });

  it("offers the import again from the page after Not now", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    sessionStorage.setItem(DISMISSED_KEY, "true");

    render(<SavedJobsImport autoOpen={false} />);

    expect(
      screen.getByRole("button", { name: "Import saved jobs" }),
    ).toBeTruthy();
  });

  it("wraps focus from the last button to the first and back so it stays inside the dialog", async () => {
    saveLocally({ jobId: JOB_ID, title: TITLE });
    render(<SavedJobsImport autoOpen />);
    await screen.findByRole("dialog");
    const confirm = screen.getByRole("button", { name: "Import" });
    const notNow = screen.getByRole("button", { name: "Not now" });

    notNow.focus();
    fireEvent.keyDown(notNow, { key: "Tab" });
    expect(document.activeElement).toBe(confirm);

    fireEvent.keyDown(confirm, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(notNow);
  });
});
