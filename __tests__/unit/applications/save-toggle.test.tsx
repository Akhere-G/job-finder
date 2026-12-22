import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveToggle } from "@/app/saved/save-toggle";
import {
  EMPLOYER,
  JOB_ID,
  TITLE,
  apiFailure,
  applicationSaved,
  fetchMock,
  requestedPaths,
  sentBodies,
  sentMethods,
  stubFetch,
} from "./application-test-helpers";

const SAVE_NAME = `Save ${TITLE} at ${EMPLOYER}`;
const UNDO_SAVING = `Undo saving ${TITLE} at ${EMPLOYER}`;
const UNDO_REMOVING = `Undo removing ${TITLE} at ${EMPLOYER}`;
const job = { jobId: JOB_ID, title: TITLE, employerName: EMPLOYER };

function toggle() {
  return screen.getByRole("button", { name: SAVE_NAME });
}

beforeEach(() => {
  stubFetch();
  window.localStorage.clear();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("save toggle for a guest", () => {
  it("keeps the save in this browser and never calls the API", async () => {
    render(<SaveToggle {...job} />);
    await waitFor(() => expect(toggle().hasAttribute("disabled")).toBe(false));

    fireEvent.click(toggle());

    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    expect(window.localStorage.getItem("buzzscout:saved-jobs:v1")).toContain(
      JOB_ID,
    );
    expect(fetchMock.mock.calls.length).toBe(0);
  });
});

describe("save toggle for a signed-in user", () => {
  it("shows an account save as pressed", () => {
    render(
      <SaveToggle
        {...job}
        account={{ application: { status: "applied", reviewState: "saved" } }}
      />,
    );

    expect(toggle().getAttribute("aria-pressed")).toBe("true");
  });

  it("saves through the API, updates at once and announces the result", async () => {
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValue(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    render(<SaveToggle {...job} account={{ application: null }} />);

    fireEvent.click(toggle());

    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    expect(requestedPaths()).toEqual([`/api/applications/${JOB_ID}`]);
    expect(sentMethods()).toEqual(["PUT"]);
    expect(sentBodies()).toEqual([{ reviewState: "saved" }]);
    expect(window.localStorage.getItem("buzzscout:saved-jobs:v1")).toBeNull();

    finish(applicationSaved());
    expect(await screen.findByText(`${TITLE} saved.`)).toBeTruthy();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
  });

  it("removes a saved job by setting the review state back to opened, and undoes it", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    render(
      <SaveToggle
        {...job}
        account={{ application: { status: "applied", reviewState: "saved" } }}
      />,
    );

    fireEvent.click(toggle());
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(await screen.findByText(`${TITLE} removed.`)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: UNDO_REMOVING }));
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => expect(sentBodies().length).toBe(2));
    expect(sentBodies()).toEqual([
      { reviewState: "opened" },
      { reviewState: "saved" },
    ]);
  });

  it("undoes a save by setting the review state back to opened", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    render(<SaveToggle {...job} account={{ application: null }} />);

    fireEvent.click(toggle());
    await screen.findByText(`${TITLE} saved.`);
    fireEvent.click(screen.getByRole("button", { name: UNDO_SAVING }));

    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    await waitFor(() => expect(sentBodies().length).toBe(2));
    expect(sentBodies()[1]).toEqual({ reviewState: "opened" });
  });

  it("rolls back and announces the error when the API refuses the save", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    render(<SaveToggle {...job} account={{ application: null }} />);

    fireEvent.click(toggle());

    expect(await screen.findByText(/couldn.t save/i)).toBeTruthy();
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).toMatch(/couldn.t save/i);
    expect(screen.queryByRole("button", { name: UNDO_SAVING })).toBeNull();
  });

  it("rolls back and announces the error when the request cannot be sent", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    render(
      <SaveToggle
        {...job}
        account={{
          application: { status: "not_applied", reviewState: "saved" },
        }}
      />,
    );

    fireEvent.click(toggle());

    expect(await screen.findByText(/couldn.t remove/i)).toBeTruthy();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
  });
});
