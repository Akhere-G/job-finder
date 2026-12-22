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
  sentBodies,
  stubFetch,
} from "./application-test-helpers";

const UNDO_NAME = `Undo status change for ${TITLE} at ${EMPLOYER}`;

function select() {
  return screen.getByRole("combobox", {
    name: `Application status for ${TITLE} at ${EMPLOYER}`,
  }) as HTMLSelectElement;
}

function renderSelect() {
  render(
    <ApplicationStatusSelect
      jobId={JOB_ID}
      title={TITLE}
      employerName={EMPLOYER}
      status="not_applied"
    />,
  );
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("undoing a status change", () => {
  it("offers no undo until the status has been changed", () => {
    renderSelect();

    expect(screen.queryByRole("button", { name: UNDO_NAME })).toBeNull();
  });

  it("offers undo after a saved change and puts the earlier status back", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderSelect();

    fireEvent.change(select(), { target: { value: "applied" } });
    const undo = await screen.findByRole("button", { name: UNDO_NAME });
    fireEvent.click(undo);

    await waitFor(() => expect(select().value).toBe("not_applied"));
    expect(sentBodies()).toEqual([
      { status: "applied" },
      { status: "not_applied" },
    ]);
    expect(
      await screen.findByText("Status restored to Not applied."),
    ).toBeTruthy();
    expect(screen.queryByRole("button", { name: UNDO_NAME })).toBeNull();
  });

  it("undoes only the latest change", async () => {
    fetchMock.mockImplementation(async () => applicationSaved());
    renderSelect();

    fireEvent.change(select(), { target: { value: "applied" } });
    await screen.findByText("Status updated to Applied.");
    fireEvent.change(select(), { target: { value: "company_rejected" } });
    await screen.findByText("Status updated to Rejected by employer.");
    fireEvent.click(screen.getByRole("button", { name: UNDO_NAME }));

    await waitFor(() => expect(select().value).toBe("applied"));
  });

  it("offers no undo when the change could not be saved", async () => {
    fetchMock.mockResolvedValue(apiFailure());
    renderSelect();

    fireEvent.change(select(), { target: { value: "applied" } });

    await waitFor(() => expect(select().value).toBe("not_applied"));
    expect(screen.queryByRole("button", { name: UNDO_NAME })).toBeNull();
  });

  it("keeps the status and the undo button and announces the error when undo fails", async () => {
    fetchMock.mockResolvedValueOnce(applicationSaved());
    renderSelect();
    fireEvent.change(select(), { target: { value: "applied" } });
    const undo = await screen.findByRole("button", { name: UNDO_NAME });

    fetchMock.mockResolvedValueOnce(apiFailure());
    fireEvent.click(undo);

    expect(
      await screen.findByText(
        `Couldn’t restore the status for ${TITLE}. Try again.`,
      ),
    ).toBeTruthy();
    expect(select().value).toBe("applied");
    expect(screen.getByRole("button", { name: UNDO_NAME })).toBeTruthy();
  });
});
