import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SavedSearchEditor } from "@/components/searches/SavedSearchEditor";
import { defaultSearchValues } from "@/lib/search/search-query";
import {
  SEARCH_ID,
  SEARCH_NAME,
  apiData,
  apiFailure,
  fetchMock,
  push,
  refresh,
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

const EDIT_VERSION = 3;
const storedValues = {
  ...defaultSearchValues,
  roles: [{ title: "Backend Engineer", years: "6" }],
  location: "london",
  workMode: "hybrid",
};

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function renderCreate(initialValues = defaultSearchValues) {
  render(<SavedSearchEditor mode="create" initialValues={initialValues} />);
}

function renderEdit() {
  render(
    <SavedSearchEditor
      mode="edit"
      searchId={SEARCH_ID}
      initialName={SEARCH_NAME}
      criteriaVersion={EDIT_VERSION}
      initialValues={storedValues}
    />,
  );
}

beforeEach(stubFetch);
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("saved search editor", () => {
  it("creates a search from the entered criteria and opens it", async () => {
    fetchMock.mockResolvedValue(
      apiData({ savedSearch: { id: SEARCH_ID }, searchRun: null }, 201),
    );
    renderCreate();

    change("Role 1", "Data Engineer");
    change("Years of experience for role 1", "2");
    change("Location", "bristol");
    fireEvent.click(screen.getByRole("button", { name: "Create search" }));

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(`/searches/${SEARCH_ID}`),
    );
    const [request] = sentRequests();
    expect(request).toMatchObject({
      path: "/api/saved-searches",
      method: "POST",
      body: {
        criteria: {
          roles: [{ title: "Data Engineer", yearsExperience: 2 }],
          location: "bristol",
        },
      },
    });
    expect(request.headers.get("Idempotency-Key")).toBeTruthy();
    expect(request.body).not.toHaveProperty("name");
  });

  it("sends the chosen name when one was entered", async () => {
    fetchMock.mockResolvedValue(
      apiData({ savedSearch: { id: SEARCH_ID }, searchRun: null }, 201),
    );
    renderCreate({ ...storedValues });

    change("Name (optional)", "London backend");
    fireEvent.click(screen.getByRole("button", { name: "Create search" }));

    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(sentRequests()[0].body).toMatchObject({ name: "London backend" });
  });

  it("announces a missing role without sending anything", async () => {
    renderCreate();

    fireEvent.click(screen.getByRole("button", { name: "Create search" }));

    await waitFor(() =>
      expect(document.getElementById("roles-error")?.textContent).toBe(
        "Enter at least one role.",
      ),
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("keeps the entries and announces the error when the request cannot be sent", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    renderCreate({ ...storedValues });

    fireEvent.click(screen.getByRole("button", { name: "Create search" }));

    expect(await screen.findByText(/couldn.t save this search/i)).toBeTruthy();
    expect(screen.getByDisplayValue("London")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
  });

  it("opens with each saved role and its years and treats a changed year as unsaved", () => {
    renderEdit();

    expect(screen.getByLabelText<HTMLInputElement>("Role 1").value).toBe(
      "Backend Engineer",
    );
    const years = screen.getByLabelText<HTMLInputElement>(
      "Years of experience for role 1",
    );
    expect(years.value).toBe("6");

    change("Years of experience for role 1", "7");

    expect(screen.getByText("You have unsaved changes.")).toBeTruthy();
  });

  it("announces unsaved changes and saves them against the version it was opened at", async () => {
    fetchMock.mockResolvedValue(
      apiData({
        savedSearch: { id: SEARCH_ID },
        searchRun: { id: "run-2", status: "complete" },
      }),
    );
    renderEdit();
    expect(screen.queryByText("You have unsaved changes.")).toBeNull();
    expect(
      screen
        .getByRole("button", { name: "Save changes" })
        .hasAttribute("disabled"),
    ).toBe(true);

    change("Work mode", "remote");
    expect(await screen.findByText("You have unsaved changes.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(
      await screen.findByText("Saved. Your results are updated."),
    ).toBeTruthy();
    expect(sentRequests()).toMatchObject([
      {
        path: `/api/saved-searches/${SEARCH_ID}`,
        method: "PATCH",
        body: {
          name: SEARCH_NAME,
          expectedCriteriaVersion: EDIT_VERSION,
          criteria: {
            workMode: "remote",
            roles: [{ title: "Backend Engineer", yearsExperience: 6 }],
          },
        },
      },
    ]);
    expect(refresh).toHaveBeenCalled();
  });

  it("offers a reload when the search was changed somewhere else", async () => {
    fetchMock.mockResolvedValue(apiFailure(409, "CRITERIA_VERSION_CONFLICT"));
    renderEdit();

    change("Work mode", "remote");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    expect(await screen.findByText(/changed somewhere else/i)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Reload" }));
    expect(refresh).toHaveBeenCalled();
  });

  it("shows the server's field errors against the field", async () => {
    fetchMock.mockResolvedValue(
      apiFailure(422, "INVALID_FIELD", [
        { field: "name", message: "Enter a name." },
      ]),
    );
    renderEdit();

    change("Work mode", "remote");
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));

    await waitFor(() =>
      expect(document.getElementById("name-error")?.textContent).toBe(
        "Enter a name.",
      ),
    );
  });
});
