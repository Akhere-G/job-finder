import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ProfileForm from "@/components/settings/ProfileForm";

const SUMMARY = "Career summary (optional)";
const SKILLS = "Skills (optional)";
const YEARS = "Years of experience (optional)";
const SAVE = "Save profile";
const SAVED = "Profile saved";
const STORED_VERSION = 3;
const NEW_VERSION = 4;
const CREATED_VERSION = 1;

type StoredProfile = {
  summary: string | null;
  skills: string[];
  yearsExperience: number | null;
  version: number;
  onboardedAt: string | null;
};

const storedProfile: StoredProfile = {
  summary: "Backend engineer working on payments APIs",
  skills: ["TypeScript", "PostgreSQL"],
  yearsExperience: 4,
  version: STORED_VERSION,
  onboardedAt: "2026-12-01T09:00:00.000Z",
};

function profileResponse(profile: Partial<StoredProfile>, status = 200) {
  return Response.json(
    {
      data: { profile: { ...storedProfile, ...profile } },
      meta: { requestId: "request-1" },
    },
    { status },
  );
}

function failed(status: number, code: string, details?: unknown) {
  return Response.json(
    {
      error: { code, message: "Something went wrong.", details },
      meta: { requestId: "request-2" },
    },
    { status },
  );
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function addToken(label: string, value: string) {
  change(label, value);
  fireEvent.keyDown(screen.getByRole("textbox", { name: label }), {
    key: "Enter",
  });
}

function press(name: string | RegExp) {
  fireEvent.click(screen.getAllByRole("button", { name })[0]);
}

function requestNumber(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const [url, init] = fetchMock.mock.calls[call];
  return {
    url: String(url),
    method: init?.method ?? "GET",
    headers: new Headers(init?.headers),
    body: init?.body ? JSON.parse(String(init.body)) : null,
  };
}

function describedText(element: HTMLElement): string {
  const ids = (element.getAttribute("aria-describedby") ?? "").split(/\s+/);
  return ids
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
}

function isUnavailable(button: HTMLElement): boolean {
  return (
    (button as HTMLButtonElement).disabled ||
    button.getAttribute("aria-disabled") === "true"
  );
}

async function loadedForm() {
  await screen.findByLabelText(SUMMARY);
}

describe("ProfileForm", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("shows a loading status and no form while the profile is being fetched", () => {
    fetchMock.mockReturnValueOnce(new Promise<Response>(() => undefined));

    render(<ProfileForm />);

    expect(screen.getByRole("status")).toBeTruthy();
    expect(screen.queryByLabelText(SUMMARY)).toBeNull();
    expect(screen.queryByRole("button", { name: SAVE })).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = requestNumber(fetchMock, 0);
    expect(request.url).toBe("/api/profile");
    expect(request.method).toBe("GET");
  });

  it("shows the stored profile in labelled fields and says editing does not change saved searches", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse({}));

    render(<ProfileForm />);
    await loadedForm();

    expect(screen.getByLabelText<HTMLTextAreaElement>(SUMMARY).value).toBe(
      storedProfile.summary,
    );
    expect(
      screen.getByRole("button", { name: "Remove TypeScript" }),
    ).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Remove PostgreSQL" }),
    ).toBeTruthy();
    expect(screen.getByRole("textbox", { name: SKILLS })).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(YEARS).value).toBe("4");
    expect(screen.getByRole("button", { name: SAVE })).toBeTruthy();
    expect(
      screen.getByText(/does not change your saved searches/i),
    ).toBeTruthy();
    expect(screen.queryByText(/nothing is saved yet/i)).toBeNull();
  });

  it("saves the typed values with the loaded version, announces it, and uses the new version for the next save", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse({}));
    render(<ProfileForm />);
    await loadedForm();
    change(SUMMARY, "Search infrastructure engineer");
    addToken(SKILLS, "Elasticsearch");
    change(YEARS, "5");
    fetchMock.mockResolvedValueOnce(
      profileResponse({
        summary: "Search infrastructure engineer",
        skills: ["TypeScript", "PostgreSQL", "elasticsearch"],
        yearsExperience: 5,
        version: NEW_VERSION,
      }),
    );

    press(SAVE);

    const saved = await screen.findByText(SAVED);
    expect(saved.closest('[role="status"]')).not.toBeNull();
    const request = requestNumber(fetchMock, 1);
    expect(request.url).toBe("/api/profile");
    expect(request.method).toBe("PUT");
    expect(request.headers.get("content-type")).toBe("application/json");
    expect(request.body).toEqual({
      summary: "Search infrastructure engineer",
      skills: ["TypeScript", "PostgreSQL", "elasticsearch"],
      yearsExperience: 5,
      expectedVersion: STORED_VERSION,
    });

    fetchMock.mockResolvedValueOnce(profileResponse({ version: 5 }));
    change(YEARS, "6");
    press(SAVE);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(requestNumber(fetchMock, 2).body).toMatchObject({
      yearsExperience: 6,
      expectedVersion: NEW_VERSION,
    });
  });

  it("shows an empty form with a note that nothing is saved yet when there is no profile, and creates it with expectedVersion 0", async () => {
    fetchMock.mockResolvedValueOnce(failed(404, "PROFILE_NOT_FOUND"));
    render(<ProfileForm />);
    await loadedForm();

    expect(screen.getByText(/nothing is saved yet/i)).toBeTruthy();
    expect(screen.getByLabelText<HTMLTextAreaElement>(SUMMARY).value).toBe("");
    expect(screen.getByLabelText<HTMLInputElement>(YEARS).value).toBe("");
    expect(screen.queryByRole("button", { name: /^Remove / })).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();

    change(SUMMARY, "New to BuzzScout");
    addToken(SKILLS, "Go");
    fetchMock.mockResolvedValueOnce(
      profileResponse(
        {
          summary: "New to BuzzScout",
          skills: ["go"],
          yearsExperience: null,
          version: CREATED_VERSION,
          onboardedAt: null,
        },
        201,
      ),
    );
    press(SAVE);

    await screen.findByText(SAVED);
    expect(requestNumber(fetchMock, 1).method).toBe("PUT");
    expect(requestNumber(fetchMock, 1).body).toEqual({
      summary: "New to BuzzScout",
      skills: ["go"],
      yearsExperience: null,
      expectedVersion: 0,
    });

    fetchMock.mockResolvedValueOnce(profileResponse({ version: 2 }));
    change(SUMMARY, "Second edit");
    press(SAVE);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(requestNumber(fetchMock, 2).body).toMatchObject({
      expectedVersion: CREATED_VERSION,
    });
  });

  it("marks the button unavailable and sends one request when it is pressed twice while saving", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse({}));
    render(<ProfileForm />);
    await loadedForm();
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );

    press(SAVE);
    press(/save/i);

    expect(
      isUnavailable(screen.getAllByRole("button", { name: /save/i })[0]),
    ).toBe(true);
    await act(async () => finish(profileResponse({ version: NEW_VERSION })));
    await screen.findByText(SAVED);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("announces a conflict and reloads the stored values and version when asked", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse({}));
    render(<ProfileForm />);
    await loadedForm();
    change(SUMMARY, "My unsaved edit");
    fetchMock.mockResolvedValueOnce(failed(409, "PROFILE_VERSION_CONFLICT"));

    press(SAVE);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/changed elsewhere/i);
    expect(screen.queryByText(SAVED)).toBeNull();

    fetchMock.mockResolvedValueOnce(
      profileResponse({
        summary: "Edited on another device",
        skills: ["Rust"],
        yearsExperience: 8,
        version: 7,
      }),
    );
    press("Reload");

    await waitFor(() =>
      expect(screen.getByLabelText<HTMLTextAreaElement>(SUMMARY).value).toBe(
        "Edited on another device",
      ),
    );
    expect(requestNumber(fetchMock, 2).url).toBe("/api/profile");
    expect(requestNumber(fetchMock, 2).method).toBe("GET");
    expect(screen.getByRole("button", { name: "Remove Rust" })).toBeTruthy();
    expect(
      screen.queryByRole("button", { name: "Remove TypeScript" }),
    ).toBeNull();
    expect(screen.getByLabelText<HTMLInputElement>(YEARS).value).toBe("8");
    expect(screen.queryByRole("alert")).toBeNull();

    fetchMock.mockResolvedValueOnce(profileResponse({ version: 8 }));
    press(SAVE);

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(4));
    expect(requestNumber(fetchMock, 3).body).toMatchObject({
      expectedVersion: 7,
    });
  });

  it("links field errors from a 422 response to the summary and skills fields and keeps the typed values", async () => {
    fetchMock.mockResolvedValueOnce(profileResponse({}));
    render(<ProfileForm />);
    await loadedForm();
    change(SUMMARY, "x".repeat(20));
    const summaryMessage = "Summary must be 1000 characters or fewer.";
    const skillMessage = "Each skill must be 40 characters or fewer.";
    fetchMock.mockResolvedValueOnce(
      failed(422, "INVALID_FIELD", [
        { field: "summary", message: summaryMessage },
        { field: "skills.0", message: skillMessage },
      ]),
    );

    press(SAVE);

    const summary = await screen.findByLabelText(SUMMARY);
    await waitFor(() =>
      expect(summary.getAttribute("aria-invalid")).toBe("true"),
    );
    expect(describedText(summary)).toContain(summaryMessage);
    const skills = screen.getByRole("textbox", { name: SKILLS });
    expect(skills.getAttribute("aria-invalid")).toBe("true");
    expect(describedText(skills)).toContain(skillMessage);
    expect(screen.getByRole("alert").textContent).toContain(summaryMessage);
    expect((summary as HTMLTextAreaElement).value).toBe("x".repeat(20));
    expect(screen.queryByText(SAVED)).toBeNull();
  });

  const SAVE_FAILURES: { failure: string; respond: () => void }[] = [
    {
      failure: "the network is down",
      respond: () => fetchMock.mockRejectedValueOnce(new TypeError("offline")),
    },
    {
      failure: "the server fails",
      respond: () =>
        fetchMock.mockResolvedValueOnce(failed(503, "DATABASE_UNAVAILABLE")),
    },
  ];

  it.each(SAVE_FAILURES)(
    "announces the problem, keeps the typed values and retries the same save when $failure",
    async ({ respond }) => {
      fetchMock.mockResolvedValueOnce(profileResponse({}));
      render(<ProfileForm />);
      await loadedForm();
      change(SUMMARY, "Typed but not saved");
      addToken(SKILLS, "Go");
      respond();

      press(SAVE);

      expect((await screen.findByRole("alert")).textContent).toMatch(/\S/);
      expect(screen.getByLabelText<HTMLTextAreaElement>(SUMMARY).value).toBe(
        "Typed but not saved",
      );
      expect(screen.getByRole("button", { name: "Remove go" })).toBeTruthy();
      expect(screen.queryByText(SAVED)).toBeNull();

      fetchMock.mockResolvedValueOnce(
        profileResponse({ version: NEW_VERSION }),
      );
      press(/save profile|try again|retry/i);

      await screen.findByText(SAVED);
      expect(fetchMock).toHaveBeenCalledTimes(3);
      expect(requestNumber(fetchMock, 2).method).toBe("PUT");
      expect(requestNumber(fetchMock, 2).body).toEqual(
        requestNumber(fetchMock, 1).body,
      );
    },
  );

  const LOAD_FAILURES: { failure: string; respond: () => void }[] = [
    {
      failure: "the network is down",
      respond: () => fetchMock.mockRejectedValueOnce(new TypeError("offline")),
    },
    {
      failure: "the server fails",
      respond: () => fetchMock.mockResolvedValueOnce(failed(500, "INTERNAL")),
    },
  ];

  it.each(LOAD_FAILURES)(
    "announces the problem and offers a retry that loads the profile when $failure",
    async ({ respond }) => {
      respond();
      render(<ProfileForm />);

      expect((await screen.findByRole("alert")).textContent).toMatch(/\S/);
      expect(screen.queryByLabelText(SUMMARY)).toBeNull();

      fetchMock.mockResolvedValueOnce(profileResponse({}));
      fireEvent.click(screen.getByRole("button", { name: /try again|retry/i }));

      await loadedForm();
      expect(screen.getByLabelText<HTMLInputElement>(YEARS).value).toBe("4");
      expect(screen.queryByRole("alert")).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(2);
      expect(requestNumber(fetchMock, 1).method).toBe("GET");
    },
  );
});
