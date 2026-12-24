import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CompleteOnboardingForm from "@/components/onboarding/CompleteOnboardingForm";
import { ONBOARDING_DRAFT_KEY } from "@/lib/accounts/onboarding-draft";
import { defaultSearchValues } from "@/lib/search/search-query";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

const SEARCH_ID = "0d9f6b1e-7c3a-4e55-9a0b-2f1c8d4e6a77";
const ANOTHER_SEARCH_ID = "5b2c8e90-1d4f-4a36-8c7e-9e3a6f0d1b22";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const START = "Start my search";
const SKILLS = "Skills (optional)";
const YEARS = "Years of experience (optional)";
const SUMMARY = "Career summary (optional)";

const draftValues = {
  ...defaultSearchValues,
  roles: [
    { title: "Data Engineer", years: "4" },
    { title: "Analytics Engineer", years: "6" },
  ],
  location: "london",
  workMode: "hybrid",
  skills: ["typescript"],
};

function storeDraft(values: typeof draftValues = draftValues) {
  localStorage.setItem(
    ONBOARDING_DRAFT_KEY,
    JSON.stringify({ version: 2, step: 4, values }),
  );
}

function onboarded() {
  return Response.json(
    {
      data: {
        profile: {},
        savedSearch: { id: SEARCH_ID },
        searchRun: { id: "run-1", status: "complete" },
      },
      meta: { requestId: "request-1" },
    },
    { status: 201 },
  );
}

function savedAsAnother() {
  return Response.json(
    {
      data: {
        savedSearch: { id: ANOTHER_SEARCH_ID },
        searchRun: { id: "run-2", status: "complete" },
      },
      meta: { requestId: "request-2" },
    },
    { status: 201 },
  );
}

function failed(status: number, code: string, details?: unknown) {
  return Response.json(
    {
      error: { code, message: "Something went wrong.", details },
      meta: { requestId: "request-3" },
    },
    { status },
  );
}

function change(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function press(name: string | RegExp) {
  fireEvent.click(screen.getAllByRole("button", { name })[0]);
}

function addToken(label: string, value: string) {
  change(label, value);
  fireEvent.keyDown(screen.getByRole("textbox", { name: label }), {
    key: "Enter",
  });
}

function storedDraft() {
  return localStorage.getItem(ONBOARDING_DRAFT_KEY);
}

function requestNumber(fetchMock: ReturnType<typeof vi.fn>, call: number) {
  const [url, init] = fetchMock.mock.calls[call];
  return {
    url: String(url),
    method: init?.method,
    headers: new Headers(init?.headers),
    body: JSON.parse(String(init?.body ?? "null")),
  };
}

function describedText(element: HTMLElement): string {
  const ids = (element.getAttribute("aria-describedby") ?? "").split(/\s+/);
  return ids
    .map((id) => document.getElementById(id)?.textContent ?? "")
    .join(" ");
}

describe("CompleteOnboardingForm", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    push.mockReset();
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("asks for the career fields, prefilled with the skills and the largest role years from the draft", () => {
    storeDraft();

    render(<CompleteOnboardingForm />);

    expect(
      screen.getByRole("button", { name: "Remove typescript" }),
    ).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>(YEARS).value).toBe("6");
    expect(screen.getByLabelText<HTMLTextAreaElement>(SUMMARY).value).toBe("");
    expect(screen.getByRole("button", { name: START })).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  const UNUSABLE_DRAFTS: { draft: string; store: () => void }[] = [
    { draft: "no draft", store: () => undefined },
    {
      draft: "a draft without a role",
      store: () => storeDraft({ ...draftValues, roles: [] }),
    },
    {
      draft: "a draft that is not valid JSON",
      store: () => localStorage.setItem(ONBOARDING_DRAFT_KEY, "{broken"),
    },
  ];

  it.each(UNUSABLE_DRAFTS)(
    "links back to onboarding and does not post when there is $draft",
    ({ store }) => {
      store();

      render(<CompleteOnboardingForm />);

      const link = screen
        .getAllByRole("link")
        .find((anchor) => anchor.getAttribute("href") === "/onboarding");
      expect(link).toBeTruthy();
      expect(screen.queryByRole("button", { name: START })).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("posts the criteria and the career fields with an idempotency key, then clears the draft before opening the new search", async () => {
    storeDraft();
    fetchMock.mockResolvedValueOnce(onboarded());
    let draftWhenNavigating: string | null = "not navigated";
    push.mockImplementation(() => {
      draftWhenNavigating = storedDraft();
    });
    render(<CompleteOnboardingForm />);
    change(SUMMARY, "Payments APIs");
    addToken(SKILLS, "PostgreSQL");
    expect(fetchMock).not.toHaveBeenCalled();

    press(START);

    await waitFor(() =>
      expect(push).toHaveBeenCalledWith(`/searches/${SEARCH_ID}`),
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const request = requestNumber(fetchMock, 0);
    expect(request.url).toBe("/api/onboarding");
    expect(request.method).toBe("POST");
    expect(request.headers.get("content-type")).toBe("application/json");
    expect(request.headers.get("idempotency-key")).toMatch(UUID_PATTERN);
    expect(request.body).toEqual({
      criteria: expect.objectContaining({
        roles: [
          { title: "Data Engineer", yearsExperience: 4 },
          { title: "Analytics Engineer", yearsExperience: 6 },
        ],
        location: "london",
        workMode: "hybrid",
        skills: ["typescript"],
      }),
      profile: {
        summary: "Payments APIs",
        skills: ["typescript", "postgresql"],
        yearsExperience: 6,
      },
    });
    expect(draftWhenNavigating).toBeNull();
    expect(storedDraft()).toBeNull();
  });

  it("sends one request when the button is pressed twice while waiting", async () => {
    storeDraft();
    let finish: (response: Response) => void = () => undefined;
    fetchMock.mockReturnValueOnce(
      new Promise<Response>((resolve) => {
        finish = resolve;
      }),
    );
    render(<CompleteOnboardingForm />);

    press(START);
    press(START);
    await act(async () => finish(onboarded()));

    await waitFor(() => expect(push).toHaveBeenCalledTimes(1));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  const FAILURES: { failure: string; respond: () => void }[] = [
    {
      failure: "the network is down",
      respond: () => fetchMock.mockRejectedValueOnce(new TypeError("offline")),
    },
    {
      failure: "the database is unavailable",
      respond: () =>
        fetchMock.mockResolvedValueOnce(failed(503, "DATABASE_UNAVAILABLE")),
    },
  ];

  it.each(FAILURES)(
    "keeps the draft, announces the problem and retries with the same idempotency key when $failure",
    async ({ respond }) => {
      storeDraft();
      respond();
      render(<CompleteOnboardingForm />);

      press(START);

      expect((await screen.findByRole("alert")).textContent).toMatch(/\S/);
      expect(push).not.toHaveBeenCalled();
      expect(storedDraft()).not.toBeNull();

      fetchMock.mockResolvedValueOnce(onboarded());
      press(/start my search|try again|retry/i);

      await waitFor(() =>
        expect(push).toHaveBeenCalledWith(`/searches/${SEARCH_ID}`),
      );
      expect(fetchMock).toHaveBeenCalledTimes(2);
      const first = requestNumber(fetchMock, 0).headers.get("idempotency-key");
      expect(requestNumber(fetchMock, 1).headers.get("idempotency-key")).toBe(
        first,
      );
      expect(storedDraft()).toBeNull();
    },
  );

  it("links a field error from a 422 response to the field and keeps the draft", async () => {
    storeDraft();
    const message = "Summary must be 1000 characters or fewer.";
    fetchMock.mockResolvedValueOnce(
      failed(422, "INVALID_FIELD", [{ field: "profile.summary", message }]),
    );
    render(<CompleteOnboardingForm />);

    press(START);

    const summary = await screen.findByLabelText(SUMMARY);
    await waitFor(() =>
      expect(summary.getAttribute("aria-invalid")).toBe("true"),
    );
    expect(describedText(summary)).toContain(message);
    expect(screen.getByRole("alert").textContent).toContain(message);
    expect(push).not.toHaveBeenCalled();
    expect(storedDraft()).not.toBeNull();
  });

  describe("when the person has already onboarded", () => {
    async function reachChoice() {
      storeDraft();
      fetchMock.mockResolvedValueOnce(failed(409, "ONBOARDING_COMPLETE"));
      render(<CompleteOnboardingForm />);
      press(START);
      await screen.findByRole("button", { name: "Save as another search" });
    }

    it("offers to save as another search or discard, and does neither until chosen", async () => {
      await reachChoice();

      expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
      expect(fetchMock).toHaveBeenCalledTimes(1);
      expect(push).not.toHaveBeenCalled();
      expect(storedDraft()).not.toBeNull();
    });

    it("saves the criteria as another search with its own idempotency key, then clears the draft and opens it", async () => {
      await reachChoice();
      fetchMock.mockResolvedValueOnce(savedAsAnother());

      press("Save as another search");

      await waitFor(() =>
        expect(push).toHaveBeenCalledWith(`/searches/${ANOTHER_SEARCH_ID}`),
      );
      const request = requestNumber(fetchMock, 1);
      expect(request.url).toBe("/api/saved-searches");
      expect(request.method).toBe("POST");
      expect(request.body).toEqual({
        criteria: expect.objectContaining({
          roles: [
            { title: "Data Engineer", yearsExperience: 4 },
            { title: "Analytics Engineer", yearsExperience: 6 },
          ],
          location: "london",
          workMode: "hybrid",
          skills: ["typescript"],
        }),
      });
      const key = request.headers.get("idempotency-key");
      expect(key).toMatch(UUID_PATTERN);
      expect(key).not.toBe(
        requestNumber(fetchMock, 0).headers.get("idempotency-key"),
      );
      expect(storedDraft()).toBeNull();
    });

    it("keeps the draft and offers the choice again when saving as another search fails", async () => {
      await reachChoice();
      fetchMock.mockResolvedValueOnce(failed(503, "DATABASE_UNAVAILABLE"));

      press("Save as another search");

      expect((await screen.findByRole("alert")).textContent).toMatch(/\S/);
      expect(push).not.toHaveBeenCalled();
      expect(storedDraft()).not.toBeNull();
      expect(
        screen.getByRole("button", { name: "Save as another search" }),
      ).toBeTruthy();
      expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
    });

    it("clears the draft and goes to the searches without saving anything when discarding", async () => {
      await reachChoice();

      press("Discard");

      await waitFor(() => expect(push).toHaveBeenCalledWith("/searches"));
      expect(storedDraft()).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });
  });
});
