import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import PageLoadError from "@/components/PageLoadError";

describe("PageLoadError", () => {
  afterEach(cleanup);

  it("keeps the page title, explains the failure with Scout and offers one retry", () => {
    const retry = vi.fn();
    render(
      <PageLoadError
        pageTitle="Settings"
        title="We couldn’t load your settings"
        retry={retry}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Settings" }),
    ).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toMatch(
      /We couldn’t load your settings/,
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
