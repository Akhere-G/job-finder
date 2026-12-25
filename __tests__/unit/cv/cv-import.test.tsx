import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SearchForm from "@/app/search/SearchForm";
import { defaultSearchValues } from "@/lib/search/search-query";
import {
  apiData,
  apiFailure,
  fetchMock,
  sentRequests,
  stubFetch,
} from "../searches/saved-search-test-helpers";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

const SUGGESTION = {
  roles: [
    { title: "Senior Backend Engineer", yearsExperience: 2 },
    { title: "Software Engineer", yearsExperience: 5 },
  ],
  skills: ["TypeScript", "PostgreSQL"],
  location: "manchester",
  workMode: "hybrid",
  truncated: false,
};

const STORED_PROFILE = {
  summary: "Builds APIs.",
  skills: ["Go"],
  yearsExperience: 3,
  version: 4,
};

function renderSearch(signedIn = false) {
  render(
    <SearchForm
      initialValues={{
        ...defaultSearchValues,
        roles: [{ title: "Designer", years: "" }],
      }}
      cvImport={{ signedIn }}
    />,
  );
}

function chooseFile() {
  const file = new File(["%PDF-1.7"], "cv.pdf", { type: "application/pdf" });
  fireEvent.change(screen.getByLabelText("Your CV (PDF or .docx)"), {
    target: { files: [file] },
  });
}

function giveConsent() {
  fireEvent.click(
    screen.getByLabelText(/I understand an AI service reads my CV/),
  );
}

function press(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

async function openReview(suggestion: object = SUGGESTION) {
  fetchMock.mockResolvedValueOnce(apiData({ suggestion }));
  chooseFile();
  giveConsent();
  press("Read my CV");
  return screen.findByRole("heading", { name: "Check what we found" });
}

function review() {
  return within(screen.getByRole("form", { name: "Check what we found" }));
}

function mainForm() {
  return within(screen.getByRole("form", { name: "Search criteria" }));
}

beforeEach(() => {
  stubFetch();
  push.mockClear();
});
afterEach(cleanup);

describe("Fill from your CV", () => {
  it("is not offered when CV import is turned off", () => {
    render(<SearchForm />);
    expect(screen.queryByText("Fill from your CV")).toBeNull();
  });

  it("asks for consent before reading the CV and sends nothing without it", () => {
    renderSearch();
    chooseFile();
    press("Read my CV");

    expect(
      screen.getByText("Confirm that you understand how your CV is read."),
    ).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the suggestion for review, then Apply fills the form without searching", async () => {
    renderSearch();
    const heading = await openReview();

    expect(document.activeElement).toBe(heading);
    expect(sentRequests()[0]).toMatchObject({
      path: "/api/cv-imports",
      method: "POST",
    });
    const body = fetchMock.mock.calls[0][1]?.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get("consent")).toBe("true");

    fireEvent.change(review().getByLabelText("Role 1"), {
      target: { value: "Staff Backend Engineer" },
    });
    fireEvent.click(review().getByRole("button", { name: "Remove role 2" }));
    press("Apply to search");

    await waitFor(() =>
      expect(
        screen.queryByRole("heading", { name: "Check what we found" }),
      ).toBeNull(),
    );
    await waitFor(() =>
      expect(
        (mainForm().getByLabelText("Role 1") as HTMLInputElement).value,
      ).toBe("Staff Backend Engineer"),
    );
    expect(
      (
        mainForm().getByLabelText(
          "Years of experience for role 1",
        ) as HTMLInputElement
      ).value,
    ).toBe("2");
    expect(mainForm().queryByLabelText("Role 2")).toBeNull();
    expect(
      (mainForm().getByLabelText("Location") as HTMLSelectElement).value,
    ).toBe("manchester");
    expect(mainForm().getByText("TypeScript")).toBeTruthy();
    expect(push).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(mainForm().getByLabelText("Role 1"));
  });

  it("keeps the form's location and work mode when the person drops the hints", async () => {
    renderSearch();
    await openReview();
    fireEvent.click(review().getByLabelText("Use this location"));
    fireEvent.click(review().getByLabelText("Use this work mode"));
    press("Apply to search");

    await waitFor(() =>
      expect(
        (mainForm().getByLabelText("Role 1") as HTMLInputElement).value,
      ).toBe("Senior Backend Engineer"),
    );
    expect(
      (mainForm().getByLabelText("Location") as HTMLSelectElement).value,
    ).toBe("uk");
    expect(
      (mainForm().getByLabelText("Work mode") as HTMLSelectElement).value,
    ).toBe("unspecified");
  });

  it("leaves the form unchanged when the person discards the suggestion", async () => {
    renderSearch();
    await openReview();
    press("Discard");

    expect(screen.queryByRole("form", { name: "Check what we found" })).toBe(
      null,
    );
    expect(
      (mainForm().getByLabelText("Role 1") as HTMLInputElement).value,
    ).toBe("Designer");
  });

  it("says when no job titles were found and can keep only the skills", async () => {
    renderSearch();
    await openReview({ roles: [], skills: ["SQL"], truncated: false });

    expect(
      screen.getByText("We couldn’t find job titles in your CV."),
    ).toBeTruthy();
    press("Keep only the skills");

    await waitFor(() => expect(mainForm().getByText("SQL")).toBeTruthy());
    expect(
      (mainForm().getByLabelText("Role 1") as HTMLInputElement).value,
    ).toBe("Designer");
  });

  it.each([
    [
      apiFailure(422, "CV_NO_TEXT"),
      "Your CV looks like a scan. Upload a version with selectable text.",
    ],
    [
      apiFailure(422, "CV_ENCRYPTED"),
      "Remove the password from your CV and try again.",
    ],
    [
      apiFailure(415, "UNSUPPORTED_MEDIA_TYPE"),
      "Upload a PDF or Word (.docx) file.",
    ],
    [
      apiFailure(422, "CV_UNREADABLE"),
      "We couldn’t read that file. Try saving it again as a PDF or .docx.",
    ],
    [
      apiFailure(413, "PAYLOAD_TOO_LARGE"),
      "Your CV is larger than 5 MB. Upload a smaller file.",
    ],
    [
      new Response(
        JSON.stringify({ error: { code: "RATE_LIMITED", message: "x" } }),
        { status: 429, headers: { "Retry-After": "1500" } },
      ),
      "You’ve read several CVs recently. Try again in 25 minutes.",
    ],
    [
      apiFailure(503, "CV_EXTRACTION_UNAVAILABLE"),
      "We couldn’t read your CV right now. Try again in a few minutes.",
    ],
    [
      apiFailure(502, "CV_EXTRACTION_FAILED"),
      "We couldn’t read your CV right now. Try again in a few minutes.",
    ],
  ])(
    "explains a failed read and keeps the file for a retry",
    async (response, message) => {
      renderSearch();
      fetchMock.mockResolvedValueOnce(response);
      chooseFile();
      giveConsent();
      press("Read my CV");

      expect(await screen.findByText(message)).toBeTruthy();
      expect(
        (screen.getByLabelText("Your CV (PDF or .docx)") as HTMLInputElement)
          .files?.length,
      ).toBe(1);
      expect(screen.getByRole("button", { name: "Read my CV" })).toHaveProperty(
        "disabled",
        false,
      );
    },
  );

  it("only offers the Profile update to signed-in people, unticked", async () => {
    renderSearch(false);
    await openReview();
    expect(review().queryByLabelText(/Also update my Profile/)).toBeNull();
    cleanup();

    renderSearch(true);
    await openReview();
    const option = review().getByLabelText(
      /Also update my Profile/,
    ) as HTMLInputElement;
    expect(option.checked).toBe(false);
    press("Apply to search");
    await waitFor(() =>
      expect(
        (mainForm().getByLabelText("Role 1") as HTMLInputElement).value,
      ).toBe("Senior Backend Engineer"),
    );
    expect(sentRequests().map(({ path }) => path)).not.toContain(
      "/api/profile",
    );
  });

  it("updates Profile skills and the largest years when ticked, with the stored version", async () => {
    renderSearch(true);
    await openReview();
    fireEvent.click(review().getByLabelText(/Also update my Profile/));
    expect(
      (
        review().getByLabelText(
          "Profile years of experience",
        ) as HTMLInputElement
      ).value,
    ).toBe("5");
    fetchMock
      .mockResolvedValueOnce(apiData({ profile: STORED_PROFILE }))
      .mockResolvedValueOnce(
        apiData({ profile: { ...STORED_PROFILE, version: 5 } }),
      );
    press("Apply to search");

    expect(await screen.findByText("Profile updated.")).toBeTruthy();
    expect(sentRequests()[2]).toMatchObject({
      path: "/api/profile",
      method: "PUT",
      body: {
        summary: "Builds APIs.",
        skills: ["TypeScript", "PostgreSQL"],
        yearsExperience: 5,
        expectedVersion: 4,
      },
    });
  });

  it("shows the Reload alert when the Profile changed elsewhere", async () => {
    renderSearch(true);
    await openReview();
    fireEvent.click(review().getByLabelText(/Also update my Profile/));
    fetchMock
      .mockResolvedValueOnce(apiData({ profile: STORED_PROFILE }))
      .mockResolvedValueOnce(apiFailure(409, "PROFILE_VERSION_CONFLICT"));
    press("Apply to search");

    const message = await screen.findByText(
      "Your profile changed elsewhere, so it wasn’t updated. Your search was still filled in.",
    );
    const alert = message.closest("[role=alert]") as HTMLElement;
    expect(
      within(alert).getByRole("link", { name: "Open Profile" }),
    ).toBeTruthy();
  });
});
