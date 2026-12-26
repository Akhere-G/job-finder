import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SaveToggle } from "@/components/applications/SaveToggle";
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

describe("save toggle for a signed-in user", () => {
  it("shows an account save as pressed", () => {
    render(
      <SaveToggle
        {...job}
        application={{ status: "applied", reviewState: "opened" }}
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
    render(<SaveToggle {...job} application={null} />);

    fireEvent.click(toggle());

    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    expect(requestedPaths()).toEqual([`/api/applications/${JOB_ID}`]);
    expect(sentMethods()).toEqual(["PUT"]);
    expect(sentBodies()).toEqual([{ status: "saved" }]);
    expect(window.localStorage.getItem("buzzscout:saved-jobs:v1")).toBeNull();

    finish(applicationSaved());
    expect(await screen.findByText(`${TITLE} saved.`)).toBeTruthy();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
    expect(toggle().textContent).toBe("Saved");
    expect(screen.queryByRole("button", { name: /undo/i })).toBeNull();
  });

  it("keeps the save announcement for screen readers only", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    render(<SaveToggle {...job} application={null} />);

    fireEvent.click(toggle());

    const status = await screen.findByText(`${TITLE} saved.`);
    expect(status.className).toContain("sr-only");
  });

  it("removes a tracked job by clearing its status when pressed again", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    render(<SaveToggle {...job} application={null} />);

    fireEvent.click(toggle());
    await screen.findByText(`${TITLE} saved.`);
    fireEvent.click(toggle());

    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(toggle().textContent).toBe("Save");
    expect(await screen.findByText(`${TITLE} removed.`)).toBeTruthy();
    expect(sentBodies()).toEqual([{ status: "saved" }, { status: null }]);
    expect(screen.queryByRole("button", { name: /undo/i })).toBeNull();
  });

  it("rolls back and announces the error when the API refuses the save", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    render(<SaveToggle {...job} application={null} />);

    fireEvent.click(toggle());

    expect(await screen.findByText(/couldn.t save/i)).toBeTruthy();
    expect(toggle().getAttribute("aria-pressed")).toBe("false");
    expect(screen.getByRole("status").textContent).toMatch(/couldn.t save/i);
    expect(screen.getByRole("status").className).not.toContain("sr-only");
  });

  it("rolls back and announces the error when the request cannot be sent", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    render(
      <SaveToggle
        {...job}
        application={{ status: "saved", reviewState: "opened" }}
      />,
    );

    fireEvent.click(toggle());

    expect(await screen.findByText(/couldn.t remove/i)).toBeTruthy();
    expect(toggle().getAttribute("aria-pressed")).toBe("true");
  });
});
