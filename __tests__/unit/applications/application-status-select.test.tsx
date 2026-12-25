import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicationStatusSelect } from "@/components/applications/ApplicationStatusSelect";
import {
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

const LABEL = `Application status for ${TITLE} at ${EMPLOYER}`;

function select() {
  const element = screen.getByRole("combobox", { name: LABEL });
  if (!(element instanceof HTMLSelectElement)) {
    throw new Error("Expected a select element.");
  }
  return element;
}

function renderSelect(status: "applied" | null = null) {
  render(
    <ApplicationStatusSelect
      jobId={JOB_ID}
      title={TITLE}
      employerName={EMPLOYER}
      status={status}
    />,
  );
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("application status select", () => {
  it("offers not tracked and the six statuses and shows the current one", () => {
    renderSelect("applied");

    const labels = screen
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(labels).toEqual([
      "Not tracked",
      "Saved",
      "Applied",
      "Interviewing",
      "Withdrew",
      "Rejected",
      "Hired",
    ]);
    expect(select().value).toBe("applied");
  });

  it("saves the new status through the API and announces it", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderSelect();

    fireEvent.change(select(), { target: { value: "interviewing" } });

    expect(select().value).toBe("interviewing");
    expect(requestedPaths()).toEqual([`/api/applications/${JOB_ID}`]);
    expect(sentBodies()).toEqual([{ status: "interviewing" }]);
    expect(
      await screen.findByText("Status updated to Interviewing."),
    ).toBeTruthy();
  });

  it("clears the status when not tracked is chosen", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderSelect("applied");

    fireEvent.change(select(), { target: { value: "" } });

    expect(sentBodies()).toEqual([{ status: null }]);
    expect(
      await screen.findByText("Status updated to Not tracked."),
    ).toBeTruthy();
  });

  it("goes back to the earlier status and announces the error when saving fails", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    renderSelect("applied");

    fireEvent.change(select(), { target: { value: "withdrew" } });

    await waitFor(() => expect(select().value).toBe("applied"));
    expect(screen.getByRole("status").textContent).toMatch(
      /couldn.t update the status/i,
    );
  });

  it("goes back to the earlier status when the request cannot be sent", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    renderSelect();

    fireEvent.change(select(), { target: { value: "applied" } });

    await waitFor(() => expect(select().value).toBe(""));
    expect(screen.getByRole("status").textContent).toMatch(
      /couldn.t update the status/i,
    );
  });
});
