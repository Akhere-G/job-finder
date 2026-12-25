import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CvImportNotice } from "@/components/cv/CvImportNotice";

afterEach(cleanup);

describe("CvImportNotice", () => {
  it("says the CV is read once and not kept, and links to the CV section of the privacy notice", () => {
    render(<CvImportNotice />);

    expect(document.body.textContent).toMatch(/not stored/);
    expect(
      screen
        .getByRole("link", { name: /how we handle your CV/i })
        .getAttribute("href"),
    ).toBe("/privacy#cv-import");
  });
});
