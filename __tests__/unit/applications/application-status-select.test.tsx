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

function renderSelect(status: "not_applied" | "applied" = "not_applied") {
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
  it("offers the four statuses with their labels and shows the current one", () => {
    renderSelect("applied");

    const labels = screen
      .getAllByRole("option")
      .map((option) => option.textContent);
    expect(labels).toEqual([
      "Not applied",
      "Applied",
      "Withdrawn",
      "Rejected by employer",
    ]);
    expect(select().value).toBe("applied");
  });

  it("saves the new status through the API and announces it", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderSelect();

    fireEvent.change(select(), { target: { value: "company_rejected" } });

    expect(select().value).toBe("company_rejected");
    expect(requestedPaths()).toEqual([`/api/applications/${JOB_ID}`]);
    expect(sentBodies()).toEqual([{ status: "company_rejected" }]);
    expect(
      await screen.findByText("Status updated to Rejected by employer."),
    ).toBeTruthy();
  });

  it("goes back to the earlier status and announces the error when saving fails", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    renderSelect("applied");

    fireEvent.change(select(), { target: { value: "user_withdrew" } });

    await waitFor(() => expect(select().value).toBe("applied"));
    expect(screen.getByRole("status").textContent).toMatch(
      /couldn.t update the status/i,
    );
  });

  it("goes back to the earlier status when the request cannot be sent", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    renderSelect();

    fireEvent.change(select(), { target: { value: "applied" } });

    await waitFor(() => expect(select().value).toBe("not_applied"));
    expect(screen.getByRole("status").textContent).toMatch(
      /couldn.t update the status/i,
    );
  });
});
