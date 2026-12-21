import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import SessionExpiredNotice from "@/components/auth/SessionExpiredNotice";

afterEach(cleanup);

it("tells the person to sign in again in a new tab so what they typed stays on the page", () => {
  render(<SessionExpiredNotice returnTo="/applications?status=open" />);

  const notice = screen.getByRole("alert");
  expect(notice.textContent).toContain("Your session has ended.");
  expect(notice.textContent).toContain("still on this page");
  const link = screen.getByRole("link", { name: /Sign in again/ });
  expect(link.getAttribute("href")).toBe(
    "/sign-in?next=%2Fapplications%3Fstatus%3Dopen",
  );
  expect(link.getAttribute("target")).toBe("_blank");
  expect(link.getAttribute("rel")).toContain("noopener");
  expect(link.textContent).toContain("opens in a new tab");
});

it("falls back to plain sign-in when the return path is not a same-site path", () => {
  render(<SessionExpiredNotice returnTo="https://evil.example/steal" />);

  expect(
    screen.getByRole("link", { name: /Sign in again/ }).getAttribute("href"),
  ).toBe("/sign-in");
});
