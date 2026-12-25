import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import CvUploadRow from "@/components/profile/CvUploadRow";

const SUGGESTION = {
  roles: [{ title: "Backend Engineer", yearsExperience: 4 }],
  skills: ["Go"],
  experiences: [],
  projects: [],
  truncated: false,
};

function cvFile() {
  return new File(["%PDF-1.7"], "cv.pdf", { type: "application/pdf" });
}

function openAndChoose() {
  fireEvent.click(screen.getByRole("button", { name: "Upload CV" }));
  fireEvent.change(screen.getByLabelText("CV file"), {
    target: { files: [cvFile()] },
  });
}

function agree() {
  fireEvent.click(screen.getByRole("checkbox", { name: /I agree/ }));
}

describe("CvUploadRow", () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("sends the file with consent and hands the suggestion over without saving anything", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json({ data: { suggestion: SUGGESTION } }),
    );
    const onSuggestion = vi.fn();
    render(<CvUploadRow onSuggestion={onSuggestion} />);

    openAndChoose();
    agree();
    fireEvent.click(screen.getByRole("button", { name: "Read my CV" }));

    await waitFor(() => expect(onSuggestion).toHaveBeenCalledTimes(1));
    expect(onSuggestion.mock.calls[0]?.[0].roles).toEqual(SUGGESTION.roles);
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe("/api/cv-imports");
    expect(init?.method).toBe("POST");
    const body = init?.body;
    if (!(body instanceof FormData)) throw new Error("Expected form data");
    expect(body.get("consent")).toBe("true");
    expect(body.get("file")).toBeInstanceOf(File);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toMatch(
      /Check it, then save your profile/,
    );
  });

  it("asks for consent before reading the CV", () => {
    render(<CvUploadRow onSuggestion={vi.fn()} />);

    openAndChoose();
    fireEvent.click(screen.getByRole("button", { name: "Read my CV" }));

    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen
        .getByRole("checkbox", { name: /I agree/ })
        .getAttribute("aria-invalid"),
    ).toBe("true");
  });

  it("explains a file it couldn't read and keeps the form as it was", async () => {
    fetchMock.mockResolvedValueOnce(
      Response.json(
        { error: { code: "CV_NO_TEXT", message: "No text." } },
        { status: 422 },
      ),
    );
    const onSuggestion = vi.fn();
    render(<CvUploadRow onSuggestion={onSuggestion} />);

    openAndChoose();
    agree();
    fireEvent.click(screen.getByRole("button", { name: "Read my CV" }));

    expect((await screen.findByRole("alert")).textContent).toMatch(
      /couldn't read that file/,
    );
    expect(onSuggestion).not.toHaveBeenCalled();
  });
});
